"""Complaint management, clustering, and citizen verification APIs."""

import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth import get_current_user, get_optional_user, record_audit, require_roles
from app.database import get_db
from app.models import (
    Assignment,
    CitizenVerification,
    Complaint,
    ComplaintCluster,
    ComplaintUpdate,
    EvidenceFile,
    Notification,
    User,
    Village,
)
from app.schemas import ComplaintCreate, ComplaintStatusUpdate, ComplaintVerifyRequest
from app.services.ai_service import classify_complaint, detect_language
from app.services.clustering_service import assign_complaint_to_cluster, recompute_cluster_stats

router = APIRouter(prefix="/api", tags=["Complaints"])


def _serialize_complaint(c: Complaint, include_citizen_pii: bool = False, db: Session | None = None) -> dict:
    active_assignment = next((a for a in c.assignments if a.is_active), None)
    evidence_count = 0
    if db is not None:
        evidence_count = db.query(EvidenceFile).filter(EvidenceFile.entity_type == "complaint", EvidenceFile.entity_id == c.id).count()

    data = {
        "id": c.id,
        "tracking_id": c.tracking_id,
        "village_id": c.village_id,
        "cluster_id": c.cluster_id,
        "cluster_code": c.cluster.cluster_code if c.cluster else None,
        "cluster_count": c.cluster.complaint_count if c.cluster else 1,
        "category": c.category,
        "title": c.title,
        "description": c.description,
        "language": c.language,
        "ward_number": c.ward_number,
        "landmark": c.landmark,
        "latitude": c.latitude,
        "longitude": c.longitude,
        "priority": c.priority,
        "status": c.status,
        "source_channel": c.source_channel,
        "offline_client_id": c.offline_client_id,
        "ai_category_confidence": c.ai_category_confidence,
        "ai_summary": c.ai_summary,
        "due_date": c.due_date.isoformat() if c.due_date else None,
        "officer_resolved_at": c.officer_resolved_at.isoformat() if c.officer_resolved_at else None,
        "citizen_verified_at": c.citizen_verified_at.isoformat() if c.citizen_verified_at else None,
        "is_demo_data": c.is_demo_data,
        "created_at": c.created_at.isoformat() if c.created_at else None,
        "updated_at": c.updated_at.isoformat() if c.updated_at else None,
        "assigned_staff": active_assignment.staff_name if active_assignment else None,
        "assigned_department": active_assignment.department if active_assignment else None,
        "evidence_count": evidence_count,
        "citizen_id": c.citizen_id,
    }
    if include_citizen_pii and c.citizen:
        data["citizen_name"] = c.citizen.full_name
        data["citizen_phone"] = c.citizen.phone
    return data


@router.post("/complaints", status_code=status.HTTP_201_CREATED)
async def create_complaint(
    payload: ComplaintCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Idempotency for offline sync retries
    if payload.offline_client_id:
        existing = db.query(Complaint).filter(Complaint.offline_client_id == payload.offline_client_id).first()
        if existing:
            return {**_serialize_complaint(existing, include_citizen_pii=True, db=db), "already_synced": True}

    ai_res = await classify_complaint(payload.title, payload.description)
    category = payload.category.strip().lower() if payload.category else ai_res["category"]
    village_id = current_user.village_id or 1
    village = db.query(Village).filter(Village.id == village_id).first()

    lat = payload.latitude if payload.latitude is not None else (village.center_lat + (payload.ward_number - 4) * 0.0012 if village else 17.1372)
    lng = payload.longitude if payload.longitude is not None else (village.center_lng + ((payload.ward_number % 3) - 1) * 0.0014 if village else 79.6248)

    tracking_id = f"GS-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"
    complaint = Complaint(
        tracking_id=tracking_id,
        citizen_id=current_user.id,
        village_id=village_id,
        category=category,
        title=payload.title.strip(),
        description=payload.description.strip(),
        language=payload.language or detect_language(payload.description),
        ward_number=payload.ward_number,
        landmark=payload.landmark.strip(),
        latitude=lat,
        longitude=lng,
        priority=ai_res["priority"],
        status="registered",
        source_channel=payload.source_channel,
        offline_client_id=payload.offline_client_id,
        ai_category_confidence=ai_res["confidence"],
        ai_summary=ai_res["summary"],
        due_date=datetime.now(timezone.utc) + timedelta(days=7 if ai_res["priority"] in {"high", "urgent"} else 14),
        is_demo_data=False,
    )
    db.add(complaint)
    db.flush()

    cluster = assign_complaint_to_cluster(db, complaint)
    db.add(ComplaintUpdate(
        complaint_id=complaint.id,
        actor_id=current_user.id,
        actor_role=current_user.role.name,
        old_status=None,
        new_status="registered",
        remark=f"Complaint registered and linked to cluster {cluster.cluster_code} ({cluster.complaint_count} total report(s)).",
    ))
    db.add(Notification(
        user_id=current_user.id,
        category="complaint_update",
        title_en=f"Complaint Registered: {tracking_id}",
        title_te=f"ఫిర్యాదు నమోదైంది: {tracking_id}",
        message_en=f"Your grievance '{complaint.title}' has been registered and linked to cluster {cluster.cluster_code}.",
        message_te=f"మీ ఫిర్యాదు '{complaint.title}' విజయవంతంగా నమోదు చేయబడింది.",
        channel="in_app",
        delivery_status="in_app_ready",
        related_entity_type="complaint",
        related_entity_id=complaint.id,
    ))
    record_audit(db, current_user.id, "complaint_created", "complaint", tracking_id, {"cluster": cluster.cluster_code, "ai_mode": ai_res["ai_mode"]})
    db.commit()
    db.refresh(complaint)
    return {**_serialize_complaint(complaint, include_citizen_pii=True, db=db), "ai_mode": ai_res["ai_mode"]}


@router.get("/complaints")
def list_complaints(
    category: Optional[str] = Query(default=None),
    ward_number: Optional[int] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    mine_only: bool = Query(default=False),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=100, le=250),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    query = db.query(Complaint)
    is_privileged = current_user and current_user.role.name in {"officer", "admin"}

    if mine_only:
        if not current_user:
            raise HTTPException(status_code=401, detail="Login required to view your complaints.")
        query = query.filter(Complaint.citizen_id == current_user.id)
    elif not is_privileged and current_user:
        # Citizens see their own complaints plus anonymized village issue metadata
        pass

    if category:
        query = query.filter(Complaint.category == category)
    if ward_number is not None:
        query = query.filter(Complaint.ward_number == ward_number)
    if status_filter:
        query = query.filter(Complaint.status == status_filter)
    if search:
        s = f"%{search.strip()}%"
        query = query.filter(
            (Complaint.title.ilike(s)) | (Complaint.description.ilike(s)) | (Complaint.tracking_id.ilike(s)) | (Complaint.landmark.ilike(s))
        )

    complaints = query.order_by(Complaint.created_at.desc()).limit(limit).all()
    results = []
    for c in complaints:
        include_pii = bool(is_privileged or (current_user and c.citizen_id == current_user.id))
        results.append(_serialize_complaint(c, include_citizen_pii=include_pii, db=db))
    return results


@router.get("/complaints/{complaint_id}")
def get_complaint(
    complaint_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if complaint_id.isdigit():
        c = db.query(Complaint).filter(Complaint.id == int(complaint_id)).first()
    else:
        c = db.query(Complaint).filter(Complaint.tracking_id == complaint_id.upper()).first()
    if not c:
        raise HTTPException(status_code=404, detail="Complaint not found.")

    is_privileged = current_user.role.name in {"officer", "admin"}
    is_owner = c.citizen_id == current_user.id
    if not is_privileged and not is_owner:
        raise HTTPException(status_code=403, detail="Not authorized to view this complaint's private details.")
    base = _serialize_complaint(c, include_citizen_pii=True, db=db)

    updates = [
        {
            "id": u.id,
            "actor_role": u.actor_role,
            "old_status": u.old_status,
            "new_status": u.new_status,
            "remark": u.remark,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in sorted(c.updates, key=lambda x: x.created_at or datetime.min.replace(tzinfo=timezone.utc))
    ]
    verifications = [
        {
            "id": v.id,
            "channel": v.channel,
            "response": v.response,
            "feedback": v.feedback,
            "verified_at": v.verified_at.isoformat() if v.verified_at else None,
        }
        for v in sorted(c.verifications, key=lambda x: x.verified_at or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    ]
    base["updates"] = updates
    base["verifications"] = verifications
    return base


@router.put("/complaints/{complaint_id}/status")
def update_complaint_status(
    complaint_id: int,
    payload: ComplaintStatusUpdate,
    officer: User = Depends(require_roles("officer", "admin")),
    db: Session = Depends(get_db),
):
    c = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Complaint not found.")

    allowed_statuses = {"registered", "assigned", "in_progress", "resolved_pending_verification", "reopened"}
    if payload.status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Officers cannot mark complaints as citizen_confirmed directly. Use 'resolved_pending_verification' to request citizen verification.",
        )

    old_status = c.status
    c.status = payload.status
    if payload.priority in {"low", "medium", "high", "urgent"}:
        c.priority = payload.priority
    if payload.status == "resolved_pending_verification":
        c.officer_resolved_at = datetime.now(timezone.utc)

    if payload.assign_staff_name:
        for a in c.assignments:
            a.is_active = False
        db.add(Assignment(
            complaint_id=c.id,
            officer_id=officer.id,
            staff_name=payload.assign_staff_name.strip(),
            department=(payload.assign_department or "Panchayat Works").strip(),
            notes=payload.remark,
            is_active=True,
        ))

    db.add(ComplaintUpdate(
        complaint_id=c.id,
        actor_id=officer.id,
        actor_role=officer.role.name,
        old_status=old_status,
        new_status=payload.status,
        remark=payload.remark or f"Status updated to {payload.status}.",
    ))

    # Notify citizen — if resolved_pending_verification, respect voice call consent!
    channel = "voice_call" if (payload.status == "resolved_pending_verification" and c.citizen and c.citizen.voice_call_consent) else "in_app"
    delivery_status = "awaiting_provider" if channel == "voice_call" else "in_app_ready"
    if payload.status == "resolved_pending_verification":
        title_en = f"Please Verify Resolution: {c.tracking_id}"
        title_te = f"పరిష్కారాన్ని ధృవీకరించండి: {c.tracking_id}"
        msg_en = f"An officer marked '{c.title}' as resolved. Please confirm if the problem is actually fixed."
        msg_te = f"అధికారి '{c.title}' సమస్య పరిష్కారమైనట్లు నమోదు చేశారు. దయచేసి నిజంగా పరిష్కారమైందో నిర్ధారించండి."
    else:
        title_en = f"Status Updated: {c.tracking_id}"
        title_te = f"స్థితి నవీకరించబడింది: {c.tracking_id}"
        msg_en = f"Complaint '{c.title}' moved to '{payload.status.replace('_', ' ')}'. {payload.remark}"
        msg_te = f"ఫిర్యాదు '{c.title}' స్థితి: '{payload.status.replace('_', ' ')}'. {payload.remark}"

    db.add(Notification(
        user_id=c.citizen_id,
        category="complaint_verification" if payload.status == "resolved_pending_verification" else "complaint_update",
        title_en=title_en,
        title_te=title_te,
        message_en=msg_en,
        message_te=msg_te,
        channel=channel,
        delivery_status=delivery_status,
        related_entity_type="complaint",
        related_entity_id=c.id,
    ))

    if c.cluster:
        recompute_cluster_stats(db, c.cluster)
    record_audit(db, officer.id, "complaint_status_updated", "complaint", c.tracking_id, {"old": old_status, "new": payload.status})
    db.commit()
    db.refresh(c)
    return _serialize_complaint(c, include_citizen_pii=True, db=db)


@router.post("/complaints/{complaint_id}/verify")
def verify_complaint(
    complaint_id: int,
    payload: ComplaintVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Complaint not found.")

    # Only complaint owner (or demo citizen testing) may verify
    if c.citizen_id != current_user.id and current_user.role.name != "admin":
        raise HTTPException(status_code=403, detail="Only the citizen who raised this complaint can verify its resolution.")

    verification = CitizenVerification(
        complaint_id=c.id,
        citizen_id=current_user.id,
        channel=payload.channel,
        response=payload.response,
        feedback=payload.feedback.strip(),
    )
    db.add(verification)

    old_status = c.status
    if payload.response == "yes_resolved":
        c.status = "citizen_confirmed"
    else:
        c.status = "disputed"
    c.citizen_verified_at = datetime.now(timezone.utc)

    db.add(ComplaintUpdate(
        complaint_id=c.id,
        actor_id=current_user.id,
        actor_role=current_user.role.name,
        old_status=old_status,
        new_status=c.status,
        remark=f"Citizen verification ({payload.channel}): {payload.response}. {payload.feedback}".strip(),
    ))

    if c.cluster:
        recompute_cluster_stats(db, c.cluster)
    record_audit(db, current_user.id, "complaint_citizen_verified", "complaint", c.tracking_id, {"response": payload.response})
    db.commit()
    db.refresh(c)
    return {
        "complaint": _serialize_complaint(c, include_citizen_pii=True, db=db),
        "verification": {
            "response": verification.response,
            "channel": verification.channel,
            "feedback": verification.feedback,
            "verified_at": verification.verified_at.isoformat() if verification.verified_at else None,
        },
    }


@router.get("/issue-clusters")
def list_issue_clusters(
    category: Optional[str] = Query(default=None),
    ward_number: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(ComplaintCluster)
    if category:
        query = query.filter(ComplaintCluster.category == category)
    if ward_number is not None:
        query = query.filter(ComplaintCluster.ward_number == ward_number)
    clusters = query.order_by(ComplaintCluster.priority_score.desc(), ComplaintCluster.complaint_count.desc()).all()
    return [
        {
            "id": cl.id,
            "cluster_code": cl.cluster_code,
            "village_id": cl.village_id,
            "title_en": cl.title_en,
            "title_te": cl.title_te,
            "summary_en": cl.summary_en,
            "summary_te": cl.summary_te,
            "category": cl.category,
            "ward_number": cl.ward_number,
            "landmark": cl.landmark,
            "latitude": cl.latitude,
            "longitude": cl.longitude,
            "complaint_count": cl.complaint_count,
            "priority_score": round(cl.priority_score, 1),
            "severity": cl.severity,
            "status": cl.status,
            "first_reported_at": cl.first_reported_at.isoformat() if cl.first_reported_at else None,
            "last_reported_at": cl.last_reported_at.isoformat() if cl.last_reported_at else None,
            "ai_generated": cl.ai_generated,
            "disputed_count": sum(1 for c in cl.complaints if c.status in {"disputed", "reopened"}),
            "citizen_confirmed_count": sum(1 for c in cl.complaints if c.status == "citizen_confirmed"),
            "awaiting_verification_count": sum(1 for c in cl.complaints if c.status == "resolved_pending_verification"),
        }
        for cl in clusters
    ]
