"""Village analytics, public accountability scorecard, predictions, and Gram Sabha reports."""

import uuid
from collections import Counter
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import record_audit, require_roles
from app.database import get_db
from app.models import (
    AuditLog,
    CompensationRecord,
    Complaint,
    ComplaintCluster,
    FarmerObjection,
    GramSabhaReport,
    User,
    Village,
)
from app.services.ai_service import (
    CATEGORY_LABELS,
    compute_predictive_issues,
    generate_gram_sabha_executive_note,
    generate_gram_sabha_report_data,
)

router = APIRouter(prefix="/api/analytics", tags=["Analytics & Reports"])


@router.get("/public-scorecard")
def get_public_scorecard(db: Session = Depends(get_db)):
    """Public village-level aggregate scorecard — ZERO citizen PII exposed."""
    village = db.query(Village).first()
    complaints = db.query(Complaint).all()
    compensations = db.query(CompensationRecord).all()
    objections = db.query(FarmerObjection).all()
    now = datetime.now(timezone.utc)

    total = len(complaints)
    officer_resolved = sum(1 for c in complaints if c.status in {"resolved_pending_verification", "citizen_confirmed"})
    citizen_confirmed = sum(1 for c in complaints if c.status == "citizen_confirmed")
    disputed = sum(1 for c in complaints if c.status in {"disputed", "reopened"})
    awaiting_ver = sum(1 for c in complaints if c.status == "resolved_pending_verification")
    overdue = sum(
        1 for c in complaints
        if c.status not in {"citizen_confirmed"}
        and c.due_date
        and (c.due_date.replace(tzinfo=timezone.utc) if c.due_date.tzinfo is None else c.due_date) < now
    )

    durations_days = []
    for c in complaints:
        if c.officer_resolved_at and c.created_at:
            end = c.officer_resolved_at.replace(tzinfo=timezone.utc) if c.officer_resolved_at.tzinfo is None else c.officer_resolved_at
            start = c.created_at.replace(tzinfo=timezone.utc) if c.created_at.tzinfo is None else c.created_at
            durations_days.append(max(0.2, (end - start).total_seconds() / 86400.0))
    avg_res_days = round(sum(durations_days) / len(durations_days), 1) if durations_days else 4.2

    cat_breakdown = []
    for cat, cnt in Counter(c.category for c in complaints).most_common():
        en, te = CATEGORY_LABELS.get(cat, (cat.title(), cat))
        cat_breakdown.append({"category": cat, "label_en": en, "label_te": te, "count": cnt})

    return {
        "village_name_en": village.name_en if village else "Kondapur Gram Panchayat",
        "village_name_te": village.name_te if village else "కొండాపూర్ గ్రామ పంచాయతీ",
        "mandal": village.mandal if village else "Suryapet",
        "district": village.district if village else "Suryapet",
        "is_demo_data": True,
        "privacy_notice": "Aggregate village metrics only. No citizen names, phone numbers, or private land records are exposed.",
        "metrics": {
            "total_complaints_received": total,
            "complaints_marked_resolved": officer_resolved,
            "citizen_confirmed_resolutions": citizen_confirmed,
            "awaiting_citizen_verification": awaiting_ver,
            "disputed_closures": disputed,
            "overdue_complaints": overdue,
            "avg_resolution_days": avg_res_days,
            "compensation_awaiting_verification": sum(1 for r in compensations if r.citizen_verification_status == "awaiting_verification"),
            "compensation_disputed": sum(1 for r in compensations if r.citizen_verification_status == "disputed"),
            "compensation_citizen_confirmed": sum(1 for r in compensations if r.citizen_verification_status == "citizen_confirmed"),
            "farmer_objections_under_review": sum(1 for o in objections if o.status in {"submitted", "under_review", "hearing_listed"}),
            "total_farmer_objections": len(objections),
        },
        "category_breakdown": cat_breakdown,
    }


@router.get("/village")
def get_village_analytics(
    user: User = Depends(require_roles("admin", "officer")),
    db: Session = Depends(get_db),
):
    village = db.query(Village).first()
    if not village:
        raise HTTPException(status_code=404, detail="No village configured.")

    complaints = db.query(Complaint).filter(Complaint.village_id == village.id).all()
    clusters = db.query(ComplaintCluster).filter(ComplaintCluster.village_id == village.id).all()
    objections = db.query(FarmerObjection).all()
    compensations = db.query(CompensationRecord).all()

    # Category counts
    category_counts = []
    for cat, cnt in Counter(c.category for c in complaints).most_common():
        en, te = CATEGORY_LABELS.get(cat, (cat.title(), cat))
        category_counts.append({"category": cat, "label_en": en, "label_te": te, "count": cnt})

    # Ward counts
    ward_counts = []
    for ward in range(1, village.total_wards + 1):
        wc = [c for c in complaints if c.ward_number == ward]
        ward_counts.append({
            "ward": f"Ward {ward}",
            "ward_number": ward,
            "total": len(wc),
            "pending": sum(1 for c in wc if c.status in {"registered", "assigned", "in_progress", "reopened"}),
            "confirmed": sum(1 for c in wc if c.status == "citizen_confirmed"),
            "disputed": sum(1 for c in wc if c.status == "disputed"),
        })

    # Status breakdown
    status_counts = [{"status": s, "count": cnt} for s, cnt in Counter(c.status for c in complaints).most_common()]

    # Monthly trend (group by YYYY-MM from created_at)
    monthly_map: dict[str, dict[str, int]] = {}
    for c in complaints:
        month_key = c.created_at.strftime("%Y-%m") if c.created_at else "2026-12"
        if month_key not in monthly_map:
            monthly_map[month_key] = {"month": month_key, "received": 0, "confirmed": 0, "disputed": 0}
        monthly_map[month_key]["received"] += 1
        if c.status == "citizen_confirmed":
            monthly_map[month_key]["confirmed"] += 1
        if c.status in {"disputed", "reopened"}:
            monthly_map[month_key]["disputed"] += 1
    monthly_trend = [monthly_map[k] for k in sorted(monthly_map.keys())]

    # Predictions
    predictions = compute_predictive_issues(db, village.id)

    # Recent audit events (anonymized action log)
    audits = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(10).all()

    return {
        "village": {
            "id": village.id,
            "name_en": village.name_en,
            "name_te": village.name_te,
            "mandal": village.mandal,
            "district": village.district,
            "total_wards": village.total_wards,
            "population": village.population,
        },
        "is_demo_data": True,
        "summary": {
            "total_complaints": len(complaints),
            "active_clusters": len(clusters),
            "citizen_confirmed": sum(1 for c in complaints if c.status == "citizen_confirmed"),
            "awaiting_verification": sum(1 for c in complaints if c.status == "resolved_pending_verification"),
            "disputed_closures": sum(1 for c in complaints if c.status in {"disputed", "reopened"}),
            "farmer_objections": len(objections),
            "compensation_disputed": sum(1 for r in compensations if r.citizen_verification_status == "disputed"),
            "compensation_awaiting": sum(1 for r in compensations if r.citizen_verification_status == "awaiting_verification"),
            "verification_rate_pct": round(
                (sum(1 for c in complaints if c.status == "citizen_confirmed") / max(1, len(complaints))) * 100, 1
            ),
        },
        "category_counts": category_counts,
        "ward_counts": ward_counts,
        "status_counts": status_counts,
        "monthly_trend": monthly_trend,
        "objection_groups": [{"group": g, "count": cnt} for g, cnt in Counter(o.issue_group for o in objections).most_common()],
        "predictions": predictions,
        "recent_audit_actions": [
            {"action": a.action, "entity_type": a.entity_type, "entity_id": a.entity_id, "created_at": a.created_at.isoformat() if a.created_at else None}
            for a in audits
        ],
    }


@router.get("/gram-sabha-reports")
def list_gram_sabha_reports(
    user: User = Depends(require_roles("admin", "officer")),
    db: Session = Depends(get_db),
):
    reports = db.query(GramSabhaReport).order_by(GramSabhaReport.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "report_code": r.report_code,
            "report_month": r.report_month,
            "ai_mode": r.ai_mode,
            "human_reviewed": r.human_reviewed,
            "reviewer_notes": r.reviewer_notes,
            "report_json": r.report_json,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in reports
    ]


@router.post("/gram-sabha-reports/generate", status_code=201)
async def generate_gram_sabha_report(
    report_month: Optional[str] = Query(default=None),
    user: User = Depends(require_roles("admin", "officer")),
    db: Session = Depends(get_db),
):
    village = db.query(Village).filter(Village.id == (user.village_id or 1)).first() or db.query(Village).first()
    if not village:
        raise HTTPException(status_code=404, detail="No village found.")
    month_str = report_month or datetime.now(timezone.utc).strftime("%Y-%m")
    data = generate_gram_sabha_report_data(db, village, month_str)
    executive_summary, ai_mode = await generate_gram_sabha_executive_note(data)
    data["executive_summary"] = executive_summary

    code = f"GSR-{month_str}-{uuid.uuid4().hex[:4].upper()}"
    rec = GramSabhaReport(
        report_code=code,
        village_id=village.id,
        report_month=month_str,
        generated_by_id=user.id,
        ai_mode=ai_mode,
        report_json=data,
        human_reviewed=False,
    )
    db.add(rec)
    record_audit(db, user.id, "gram_sabha_report_generated", "gram_sabha_report", code, {"month": month_str, "ai_mode": ai_mode})
    db.commit()
    db.refresh(rec)
    return {
        "id": rec.id,
        "report_code": rec.report_code,
        "report_month": rec.report_month,
        "ai_mode": rec.ai_mode,
        "human_reviewed": rec.human_reviewed,
        "report_json": rec.report_json,
        "created_at": rec.created_at.isoformat() if rec.created_at else None,
    }


@router.put("/gram-sabha-reports/{report_id}/review")
def mark_report_reviewed(
    report_id: int,
    notes: str = Query(default="Reviewed for Gram Sabha presentation"),
    user: User = Depends(require_roles("admin", "officer")),
    db: Session = Depends(get_db),
):
    rec = db.query(GramSabhaReport).filter(GramSabhaReport.id == report_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Report not found.")
    rec.human_reviewed = True
    rec.reviewer_notes = notes
    record_audit(db, user.id, "gram_sabha_report_reviewed", "gram_sabha_report", rec.report_code)
    db.commit()
    return {"id": rec.id, "human_reviewed": True, "reviewer_notes": rec.reviewer_notes}
