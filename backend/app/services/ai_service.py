"""AI service integrating Gemini API with deterministic Telugu/English fallback."""

import json
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

import httpx
from sqlalchemy.orm import Session

from app.config import GEMINI_API_KEY, GEMINI_MODEL
from app.models import (
    CompensationRecord,
    Complaint,
    ComplaintCluster,
    FarmerObjection,
    Village,
)

CATEGORY_KEYWORDS = {
    "water": [
        "water", "drinking", "tap", "pipe", "bore", "leak", "supply", "tank", "pump",
        "నీళ్లు", "నీరు", "త్రాగునీరు", "తాగునీరు", "పైపు", "నల్లా", "బోరు", "నీళ్ల", "neellu", "neeru", "paani", "tank",
    ],
    "roads": [
        "road", "pothole", "bridge", "mud", "street", "damaged", "repair", "access",
        "రోడ్డు", "గుంత", "గుంతలు", "దారి", "మార్గం", "రోడ్", "rodd", "roaddu",
    ],
    "drainage": [
        "drain", "drainage", "sewer", "gutter", "overflow", "dirty water", "mosquito", "stagnant", "smell",
        "డ్రైనేజీ", "కాలువ", "మురుగు", "దుర్వాసన", "దోమలు", "drainage", "kaluva",
    ],
    "streetlight": [
        "light", "streetlight", "lamp", "bulb", "dark", "pole", "power", "electricity",
        "లైట్", "దీపం", "వీధి దీపం", "కరెంట్", "చీకటి", "లైట్లు", "lightu", "current",
    ],
    "sanitation": [
        "garbage", "trash", "waste", "clean", "toilet", "sanitation", "dustbin",
        "చెత్త", "శుభ్రత", "టాయిలెట్", "దుర్గంధం", "chetha",
    ],
    "land": [
        "land", "survey", "acquisition", "compensation", "farmer", "acre", "patta", "notice", "hearing",
        "భూమి", "సర్వే", "పరిహారం", "రైతు", "సేకరణ", "నోటీసు", "bhoomi", "pariharam",
    ],
    "pension_welfare": [
        "pension", "ration", "scheme", "card", "subsidy", "benefit", "aadhaar", "rythu",
        "పెన్షన్", "రేషన్", "పథకం", "సబ్సిడీ", "కార్డు",
    ],
}

CATEGORY_LABELS = {
    "water": ("Drinking Water", "త్రాగునీరు"),
    "roads": ("Roads & Access", "రోడ్లు & మార్గాలు"),
    "drainage": ("Drainage & Sanitation", "డ్రైనేజీ & మురుగు కాలువలు"),
    "streetlight": ("Streetlights & Power", "వీధి దీపాలు & విద్యుత్"),
    "sanitation": ("Waste & Cleanliness", "చెత్త & పరిశుభ్రత"),
    "land": ("Land & Compensation", "భూమి & పరిహారం"),
    "pension_welfare": ("Schemes & Welfare", "పథకాలు & సంక్షేమం"),
    "other": ("General Civic Issue", "సాధారణ గ్రామ సమస్య"),
}


def detect_language(text: str) -> str:
    telugu_chars = len(re.findall(r"[\u0C00-\u0C7F]", text))
    latin_chars = len(re.findall(r"[A-Za-z]", text))
    if telugu_chars > 0 and latin_chars > 2:
        return "mixed"
    if telugu_chars > 0:
        return "te"
    return "en"


def classify_complaint_local(text: str) -> dict[str, Any]:
    lower = text.lower()
    scores: dict[str, int] = {}
    for cat, keywords in CATEGORY_KEYWORDS.items():
        score = sum(1 for kw in keywords if kw.lower() in lower)
        if score > 0:
            scores[cat] = score

    if not scores:
        return {
            "category": "other",
            "confidence": 0.45,
            "priority": "medium",
            "summary": text[:160].strip(),
            "ai_mode": "demo_local",
        }

    best_cat = max(scores, key=lambda k: scores[k])
    total_hits = sum(scores.values())
    confidence = min(0.95, 0.58 + (scores[best_cat] / max(1, total_hits)) * 0.30 + min(0.08, scores[best_cat] * 0.03))

    urgent_words = [
        "3 days", "three days", "week", "emergency", "no water", "overflow", "accident", "danger",
        "మూడు రోజులుగా", "వారంగా", "రావడం లేదు", "ప్రమాదం", "నీళ్లు రావడం లేదు", "తక్షణమే",
    ]
    priority = "high" if any(w in lower for w in urgent_words) else ("medium" if best_cat in {"water", "drainage", "roads"} else "low")
    if best_cat == "water" and any(w in lower for w in ["no water", "రావడం లేదు", "మూడు రోజులుగా", "pipeline burst"]):
        priority = "urgent"

    label_en, _ = CATEGORY_LABELS.get(best_cat, ("General Issue", ""))
    return {
        "category": best_cat,
        "confidence": round(confidence, 2),
        "priority": priority,
        "summary": f"[{label_en}] {text[:140].strip()}",
        "ai_mode": "demo_local",
    }


async def classify_complaint(title: str, description: str) -> dict[str, Any]:
    """Use Gemini API when configured; fall back to local Telugu/English NLP."""
    combined = f"{title}. {description}"
    if not GEMINI_API_KEY:
        return classify_complaint_local(combined)

    prompt = (
        "Classify this Indian rural Panchayat grievance (may be Telugu, English, or mixed). "
        "Return strict JSON with keys: category (one of water, roads, drainage, streetlight, sanitation, land, pension_welfare, other), "
        "confidence (0.0-1.0), priority (low, medium, high, urgent), summary (short English summary max 140 chars).\n"
        f"Text: {combined}"
    )
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                url,
                params={"key": GEMINI_API_KEY},
                json={"contents": [{"parts": [{"text": prompt}]}]},
            )
            resp.raise_for_status()
            data = resp.json()
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
            json_match = re.search(r"\{.*\}", raw_text, re.DOTALL)
            if json_match:
                parsed = json.loads(json_match.group(0))
                cat = parsed.get("category", "other")
                if cat not in CATEGORY_LABELS:
                    cat = "other"
                return {
                    "category": cat,
                    "confidence": float(parsed.get("confidence", 0.78)),
                    "priority": parsed.get("priority", "medium"),
                    "summary": str(parsed.get("summary", title))[:160],
                    "ai_mode": "gemini",
                }
    except Exception:
        pass

    result = classify_complaint_local(combined)
    result["ai_mode"] = "demo_local"
    return result


def compute_predictive_issues(db: Session, village_id: int) -> list[dict[str, Any]]:
    """Analyze historical complaints to identify recurring problem areas with confidence levels."""
    complaints = db.query(Complaint).filter(Complaint.village_id == village_id).all()
    if not complaints:
        return []

    ward_cat_counts = Counter((c.ward_number, c.category) for c in complaints)
    now = datetime.now(timezone.utc)
    recent_cutoff = now - timedelta(days=30)

    predictions = []
    for (ward, cat), count in ward_cat_counts.most_common(6):
        if count < 2:
            continue
        matching = [c for c in complaints if c.ward_number == ward and c.category == cat]
        recent_count = sum(
            1 for c in matching
            if c.created_at and (c.created_at.replace(tzinfo=timezone.utc) if c.created_at.tzinfo is None else c.created_at) >= recent_cutoff
        )
        unresolved = sum(1 for c in matching if c.status not in {"citizen_confirmed"})
        disputed = sum(1 for c in matching if c.status in {"disputed", "reopened"})

        confidence = min(0.89, round(0.42 + min(0.32, count * 0.015) + min(0.15, disputed * 0.05), 2))
        risk_level = "high" if count >= 8 or disputed >= 2 else ("moderate" if count >= 4 else "watch")
        label_en, label_te = CATEGORY_LABELS.get(cat, ("Issue", "సమస్య"))

        if cat == "water":
            pattern_en = "Repeated drinking-water pressure/supply interruptions likely to recur without pipe/valve inspection."
            pattern_te = "పైప్/వాల్వ్ తనిఖీ లేకపోతే త్రాగునీటి సరఫరా సమస్యలు మళ్ళీ వచ్చే అవకాశం ఉంది."
        elif cat == "drainage":
            pattern_en = "Drainage blockages and overflow risk tend to spike during rainfall cycles in this ward."
            pattern_te = "వర్షాల సమయంలో ఈ వార్డులో డ్రైనేజీ మురుగు కాలువలు పొంగే ప్రమాదం ఎక్కువ."
        elif cat == "roads":
            pattern_en = "Surface wear and pothole clustering may worsen under tractor/heavy vehicle movement."
            pattern_te = "భారీ వాహనాల రాకపోకలతో రోడ్డు గుంతలు మరింత పెరిగే అవకాశం ఉంది."
        elif cat == "streetlight":
            pattern_en = "Recurring evening lighting outages indicate aging pole fixtures or feeder faults."
            pattern_te = "సాయంత్రం వీధి దీపాలు తరచూ ఆగిపోతున్నాయి; పోల్/వైరింగ్ మరమ్మత్తు అవసరం."
        else:
            pattern_en = f"Recurring {label_en.lower()} complaints observed over recent reporting periods."
            pattern_te = f"ఇటీవల {label_te} పై తరచూ ఫిర్యాదులు నమోదవుతున్నాయి."

        predictions.append({
            "ward_number": ward,
            "category": cat,
            "category_label_en": label_en,
            "category_label_te": label_te,
            "risk_level": risk_level,
            "confidence": confidence,
            "supporting_total_complaints": count,
            "recent_30d_complaints": recent_count,
            "unresolved_count": unresolved,
            "disputed_count": disputed,
            "forecast_note_en": pattern_en,
            "forecast_note_te": pattern_te,
            "disclaimer_en": "Pattern-based estimate from historical complaints; not a guaranteed outcome.",
        })

    return predictions


def generate_gram_sabha_report_data(db: Session, village: Village, report_month: str) -> dict[str, Any]:
    """Generate structured monthly Gram Sabha priority intelligence report."""
    complaints = db.query(Complaint).filter(Complaint.village_id == village.id).all()
    clusters = (
        db.query(ComplaintCluster)
        .filter(ComplaintCluster.village_id == village.id)
        .order_by(ComplaintCluster.priority_score.desc(), ComplaintCluster.complaint_count.desc())
        .all()
    )
    objections = db.query(FarmerObjection).all()
    compensations = db.query(CompensationRecord).all()

    total_complaints = len(complaints)
    pending_complaints = sum(1 for c in complaints if c.status in {"registered", "assigned", "in_progress"})
    awaiting_verification = sum(1 for c in complaints if c.status == "resolved_pending_verification")
    confirmed_resolved = sum(1 for c in complaints if c.status == "citizen_confirmed")
    disputed_count = sum(1 for c in complaints if c.status in {"disputed", "reopened"})

    # Ward-wise summaries
    ward_summary = []
    for ward in range(1, village.total_wards + 1):
        wc = [c for c in complaints if c.ward_number == ward]
        if not wc:
            continue
        top_cat = Counter(c.category for c in wc).most_common(1)[0][0]
        top_en, top_te = CATEGORY_LABELS.get(top_cat, ("General", "సాధారణ"))
        ward_summary.append({
            "ward_number": ward,
            "total_complaints": len(wc),
            "pending": sum(1 for c in wc if c.status in {"registered", "assigned", "in_progress", "reopened"}),
            "disputed": sum(1 for c in wc if c.status == "disputed"),
            "citizen_confirmed": sum(1 for c in wc if c.status == "citizen_confirmed"),
            "primary_issue_en": top_en,
            "primary_issue_te": top_te,
        })

    # Recurring problems from clusters
    recurring_problems = [
        {
            "cluster_code": cl.cluster_code,
            "title_en": cl.title_en,
            "title_te": cl.title_te,
            "category": cl.category,
            "ward_number": cl.ward_number,
            "affected_citizens": cl.complaint_count,
            "severity": cl.severity,
            "priority_score": round(cl.priority_score, 1),
            "status": cl.status,
        }
        for cl in clusters[:8]
    ]

    # Objection trends
    obj_groups = Counter(o.issue_group for o in objections)
    objection_trends = [
        {"issue_group": group, "count": cnt}
        for group, cnt in obj_groups.most_common()
    ]

    # Compensation concerns
    comp_disputed = sum(1 for r in compensations if r.citizen_verification_status == "disputed")
    comp_awaiting = sum(1 for r in compensations if r.citizen_verification_status == "awaiting_verification")
    comp_confirmed = sum(1 for r in compensations if r.citizen_verification_status == "citizen_confirmed")
    total_assessed = sum(r.assessed_amount_inr for r in compensations)
    total_recorded_paid = sum(r.recorded_paid_amount_inr for r in compensations)

    # Suggested discussion topics & indicative budget categories (for human Gram Sabha review)
    discussion_topics = []
    budget_categories = []
    for cl in clusters[:5]:
        label_en, label_te = CATEGORY_LABELS.get(cl.category, ("Civic Issue", "గ్రామ సమస్య"))
        discussion_topics.append({
            "topic_en": f"Ward {cl.ward_number} — {cl.title_en} ({cl.complaint_count} linked citizen reports)",
            "topic_te": f"వార్డు {cl.ward_number} — {cl.title_te} ({cl.complaint_count} పౌర ఫిర్యాదులు)",
            "priority": cl.severity,
        })
        budget_share = "High Priority Allocation Review" if cl.severity in {"critical", "high"} else "Routine Maintenance Review"
        budget_categories.append({
            "category_en": f"{label_en} — Ward {cl.ward_number}",
            "category_te": f"{label_te} — వార్డు {cl.ward_number}",
            "basis_en": f"{cl.complaint_count} citizen reports; priority score {round(cl.priority_score, 1)}",
            "suggested_tier": budget_share,
        })

    if comp_disputed > 0 or len(objections) > 0:
        discussion_topics.append({
            "topic_en": f"Land Acquisition Transparency: {len(objections)} farmer objections & {comp_disputed} disputed compensation payouts",
            "topic_te": f"భూ సేకరణ పారదర్శకత: {len(objections)} రైతు అభ్యంతరాలు & {comp_disputed} వివాదాస్పద పరిహార చెల్లింపులు",
            "priority": "high",
        })

    return {
        "report_month": report_month,
        "village_name_en": village.name_en,
        "village_name_te": village.name_te,
        "mandal": village.mandal,
        "district": village.district,
        "is_demo_data": True,
        "human_review_required_notice_en": (
            "AI-assisted draft for Gram Sabha discussion only. All budget allocations, legal matters, "
            "and land acquisition decisions must be reviewed and decided by elected representatives and authorized officials."
        ),
        "human_review_required_notice_te": (
            "ఇది గ్రామ సభ చర్చ కోసం AI సహాయంతో రూపొందించిన ముసాయిదా మాత్రమే. "
            "తుది బడ్జెట్ మరియు చట్టపరమైన నిర్ణయాలు ప్రజాప్రతినిధులు మరియు అధికారులే తీసుకోవాలి."
        ),
        "overview": {
            "total_complaints": total_complaints,
            "pending_complaints": pending_complaints,
            "awaiting_citizen_verification": awaiting_verification,
            "citizen_confirmed_resolutions": confirmed_resolved,
            "disputed_or_reopened": disputed_count,
            "total_affected_in_top_clusters": sum(c.complaint_count for c in clusters[:5]),
        },
        "recurring_problems": recurring_problems,
        "ward_summaries": ward_summary,
        "compensation_summary": {
            "total_records": len(compensations),
            "citizen_confirmed": comp_confirmed,
            "awaiting_verification": comp_awaiting,
            "disputed": comp_disputed,
            "total_assessed_inr": total_assessed,
            "total_officer_recorded_paid_inr": total_recorded_paid,
        },
        "farmer_objection_trends": objection_trends,
        "suggested_discussion_topics": discussion_topics,
        "suggested_budget_categories": budget_categories,
        "predictive_risks": compute_predictive_issues(db, village.id)[:4],
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


async def generate_gram_sabha_executive_note(report_data: dict[str, Any]) -> tuple[str, str]:
    """Return (executive_summary_text, ai_mode)."""
    ov = report_data["overview"]
    fallback_note = (
        f"In {report_data['report_month']}, {report_data['village_name_en']} logged {ov['total_complaints']} "
        f"grievances ({ov['citizen_confirmed_resolutions']} citizen-confirmed, {ov['awaiting_citizen_verification']} awaiting "
        f"verification, and {ov['disputed_or_reopened']} disputed/reopened). "
        f"Top priority discussion items focus on recurring ward-level infrastructure clusters and "
        f"{report_data['compensation_summary']['disputed']} disputed compensation records. "
        "Note: Human Gram Sabha review is required before finalizing any budget category."
    )
    if not GEMINI_API_KEY:
        return fallback_note, "demo_local"

    prompt = (
        "Write a concise 3-sentence neutral executive summary for a village Gram Sabha meeting based ONLY on this aggregate JSON. "
        "Remind readers that AI suggestions require human review and do not make final budget decisions.\n"
        f"{json.dumps(report_data['overview'])}, top_clusters={json.dumps(report_data['recurring_problems'][:3])}"
    )
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                url,
                params={"key": GEMINI_API_KEY},
                json={"contents": [{"parts": [{"text": prompt}]}]},
            )
            resp.raise_for_status()
            text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
            if text:
                return text, "gemini"
    except Exception:
        pass
    return fallback_note, "demo_local"
