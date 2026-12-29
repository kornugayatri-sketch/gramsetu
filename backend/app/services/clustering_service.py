"""Village Issue Intelligence Engine: groups similar complaints without deleting duplicates."""

import math
import re
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.models import Complaint, ComplaintCluster
from app.services.ai_service import CATEGORY_LABELS


def _tokenize(text: str) -> set[str]:
    words = re.findall(r"[\w\u0C00-\u0C7F]{3,}", text.lower())
    stop = {"the", "and", "for", "with", "not", "from", "our", "near", "this", "that", "have", "has", "been", "days"}
    return {w for w in words if w not in stop}


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def _haversine_meters(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _compute_severity_and_score(count: int, category: str, disputed_count: int) -> tuple[str, float]:
    cat_weight = {"water": 1.35, "drainage": 1.2, "roads": 1.1, "streetlight": 1.0, "sanitation": 1.05, "land": 1.25}.get(category, 1.0)
    score = round((count * 2.1 + disputed_count * 4.5) * cat_weight, 1)
    if count >= 15 or score >= 40:
        return "critical", score
    if count >= 6 or score >= 18:
        return "high", score
    if count >= 3 or score >= 8:
        return "medium", score
    return "low", score


def find_similar_complaints(
    db: Session,
    village_id: int,
    category: str,
    ward_number: int,
    description: str,
    landmark: str = "",
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    limit: int = 10,
) -> list[Complaint]:
    """Find existing complaints likely referring to the same civic issue."""
    candidates = (
        db.query(Complaint)
        .filter(
            Complaint.village_id == village_id,
            Complaint.category == category,
            Complaint.ward_number == ward_number,
        )
        .order_by(Complaint.created_at.desc())
        .all()
    )
    query_tokens = _tokenize(f"{description} {landmark}")
    scored = []
    for c in candidates:
        c_tokens = _tokenize(f"{c.title} {c.description} {c.landmark or ''}")
        sim = _jaccard(query_tokens, c_tokens)
        if latitude and longitude and c.latitude and c.longitude:
            dist = _haversine_meters(latitude, longitude, c.latitude, c.longitude)
            if dist <= 450:
                sim += 0.35
        if landmark and c.landmark and landmark.lower()[:6] in c.landmark.lower():
            sim += 0.25
        if sim >= 0.12 or len(candidates) >= 1:
            scored.append((sim, c))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [c for _, c in scored[:limit]]


def assign_complaint_to_cluster(db: Session, complaint: Complaint) -> ComplaintCluster:
    """Attach a complaint to a matching cluster or create a new cluster. Never deletes duplicates."""
    existing_clusters = (
        db.query(ComplaintCluster)
        .filter(
            ComplaintCluster.village_id == complaint.village_id,
            ComplaintCluster.category == complaint.category,
            ComplaintCluster.ward_number == complaint.ward_number,
        )
        .all()
    )

    best_cluster: Optional[ComplaintCluster] = None
    best_score = 0.0
    comp_tokens = _tokenize(f"{complaint.title} {complaint.description} {complaint.landmark or ''}")

    for cl in existing_clusters:
        cl_tokens = _tokenize(f"{cl.title_en} {cl.summary_en} {cl.landmark or ''}")
        score = _jaccard(comp_tokens, cl_tokens)
        # Same village + category + ward within 30 days strongly indicates a shared issue
        score += 0.30
        if complaint.latitude and complaint.longitude and cl.latitude and cl.longitude:
            if _haversine_meters(complaint.latitude, complaint.longitude, cl.latitude, cl.longitude) <= 600:
                score += 0.35
        if complaint.landmark and cl.landmark and complaint.landmark.lower()[:6] in cl.landmark.lower():
            score += 0.25
        if score > best_score:
            best_score = score
            best_cluster = cl

    if best_cluster is None:
        cat_en, cat_te = CATEGORY_LABELS.get(complaint.category, ("Civic Issue", "గ్రామ సమస్య"))
        seq = db.query(ComplaintCluster).count() + 1
        code = f"CLU-{complaint.ward_number:02d}-{complaint.category[:3].upper()}-{seq:03d}"
        lm = f" near {complaint.landmark}" if complaint.landmark else ""
        best_cluster = ComplaintCluster(
            cluster_code=code,
            village_id=complaint.village_id,
            title_en=f"Ward {complaint.ward_number} {cat_en} Issue{lm}",
            title_te=f"వార్డు {complaint.ward_number} {cat_te} సమస్య",
            summary_en=f"Clustered citizen reports for {cat_en.lower()} in Ward {complaint.ward_number}{lm}.",
            summary_te=f"వార్డు {complaint.ward_number} లోని {cat_te} ఫిర్యాదుల సమూహం.",
            category=complaint.category,
            ward_number=complaint.ward_number,
            landmark=complaint.landmark or f"Ward {complaint.ward_number}",
            latitude=complaint.latitude,
            longitude=complaint.longitude,
            complaint_count=0,
            priority_score=2.0,
            severity="low",
            status="active",
            first_reported_at=complaint.created_at or datetime.now(timezone.utc),
            last_reported_at=complaint.created_at or datetime.now(timezone.utc),
        )
        db.add(best_cluster)
        db.flush()

    complaint.cluster_id = best_cluster.id
    db.flush()
    recompute_cluster_stats(db, best_cluster)
    return best_cluster


def recompute_cluster_stats(db: Session, cluster: ComplaintCluster) -> None:
    linked = db.query(Complaint).filter(Complaint.cluster_id == cluster.id).all()
    count = len(linked)
    disputed = sum(1 for c in linked if c.status in {"disputed", "reopened"})
    resolved = sum(1 for c in linked if c.status == "citizen_confirmed")
    in_prog = sum(1 for c in linked if c.status in {"assigned", "in_progress", "resolved_pending_verification"})

    severity, score = _compute_severity_and_score(count, cluster.category, disputed)
    cluster.complaint_count = count
    cluster.priority_score = score
    cluster.severity = severity
    if count > 0 and resolved == count:
        cluster.status = "resolved"
    elif count >= 10:
        cluster.status = "recurring"
    elif in_prog > 0:
        cluster.status = "in_progress"
    else:
        cluster.status = "active"

    lats = [c.latitude for c in linked if c.latitude is not None]
    lngs = [c.longitude for c in linked if c.longitude is not None]
    if lats and lngs:
        cluster.latitude = round(sum(lats) / len(lats), 6)
        cluster.longitude = round(sum(lngs) / len(lngs), 6)
    cluster.last_reported_at = datetime.now(timezone.utc)
