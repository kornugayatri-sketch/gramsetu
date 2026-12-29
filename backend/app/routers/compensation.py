"""Compensation tracking and citizen payment verification APIs."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth import get_current_user, record_audit, require_roles
from app.database import get_db
from app.models import CompensationRecord, CompensationVerification, Notification, User
from app.schemas import CompensationOfficerUpdate, CompensationVerifyRequest

router = APIRouter(prefix="/api/compensation", tags=["Compensation"])


def _serialize_comp(r: CompensationRecord, include_pii: bool = False) -> dict:
    data = {
        "id": r.id,
        "compensation_code": r.compensation_code,
        "project_id": r.project_id,
        "project_title_en": r.project.title_en if r.project else None,
        "project_title_te": r.project.title_te if r.project else None,
        "farmer_id": r.farmer_id,
        "survey_number": r.survey_number,
        "area_acres": r.area_acres,
        "assessed_amount_inr": r.assessed_amount_inr,
        "recorded_paid_amount_inr": r.recorded_paid_amount_inr,
        "payment_date": str(r.payment_date) if r.payment_date else None,
        "payment_reference": r.payment_reference,
        "officer_status": r.officer_status,
        "citizen_verification_status": r.citizen_verification_status,
        "rate_source_note": r.rate_source_note,
        "is_demo_data": r.is_demo_data,
        "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        "verifications": [
            {
                "id": v.id,
                "response": v.response,
                "claimed_amount_inr": v.claimed_amount_inr,
                "notes": v.notes,
                "channel": v.channel,
                "verified_at": v.verified_at.isoformat() if v.verified_at else None,
            }
            for v in sorted(r.verifications, key=lambda x: x.verified_at or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
        ],
    }
    if include_pii and r.farmer:
        data["farmer_name"] = r.farmer.full_name
        data["farmer_phone"] = r.farmer.phone
    return data


@router.get("")
def list_compensations(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    is_privileged = current_user.role.name in {"officer", "admin"}
    query = db.query(CompensationRecord)
    if not is_privileged:
        query = query.filter(CompensationRecord.farmer_id == current_user.id)
    records = query.order_by(CompensationRecord.updated_at.desc()).all()
    return [_serialize_comp(r, include_pii=True) for r in records]


@router.get("/{comp_id}")
def get_compensation(comp_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if comp_id.isdigit():
        r = db.query(CompensationRecord).filter(CompensationRecord.id == int(comp_id)).first()
    else:
        r = db.query(CompensationRecord).filter(CompensationRecord.compensation_code == comp_id.upper()).first()
    if not r:
        raise HTTPException(status_code=404, detail="Compensation record not found.")
    if current_user.role.name not in {"officer", "admin"} and r.farmer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to view this compensation record.")
    return _serialize_comp(r, include_pii=True)


@router.put("/{comp_id}/record-payment")
def officer_update_compensation(
    comp_id: int,
    payload: CompensationOfficerUpdate,
    officer: User = Depends(require_roles("officer", "admin")),
    db: Session = Depends(get_db),
):
    """Officer records payment status; NEVER marks citizen_verification_status as confirmed."""
    r = db.query(CompensationRecord).filter(CompensationRecord.id == comp_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Compensation record not found.")

    r.recorded_paid_amount_inr = payload.recorded_paid_amount_inr
    r.payment_date = payload.payment_date
    r.payment_reference = payload.payment_reference
    r.officer_status = payload.officer_status
    # Reset to awaiting citizen confirmation whenever payment amount changes
    r.citizen_verification_status = "awaiting_verification"

    channel = "voice_call" if (r.farmer and r.farmer.voice_call_consent) else "in_app"
    db.add(Notification(
        user_id=r.farmer_id,
        category="compensation_verification",
        title_en=f"Please Confirm Compensation Receipt ({r.compensation_code})",
        title_te=f"పరిహారం చెల్లింపును ధృవీకరించండి ({r.compensation_code})",
        message_en=f"An officer recorded ₹{r.recorded_paid_amount_inr:,.0f} as paid for Survey {r.survey_number}. Please confirm if you received this amount.",
        message_te=f"సర్వే {r.survey_number} కోసం ₹{r.recorded_paid_amount_inr:,.0f} చెల్లించినట్లు అధికారి నమోదు చేశారు. ఆ మొత్తం మీకు అందిందో లేదో ధృవీకరించండి.",
        channel=channel,
        delivery_status="awaiting_provider" if channel == "voice_call" else "in_app_ready",
        related_entity_type="compensation",
        related_entity_id=r.id,
    ))
    record_audit(db, officer.id, "compensation_payment_recorded", "compensation", r.compensation_code, {"amount": payload.recorded_paid_amount_inr, "officer_status": payload.officer_status})
    db.commit()
    db.refresh(r)
    return _serialize_comp(r, include_pii=True)


@router.post("/{comp_id}/verify")
def verify_compensation(
    comp_id: int,
    payload: CompensationVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    r = db.query(CompensationRecord).filter(CompensationRecord.id == comp_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Compensation record not found.")
    if r.farmer_id != current_user.id and current_user.role.name != "admin":
        raise HTTPException(status_code=403, detail="Only the beneficiary farmer can verify this compensation payment.")

    v = CompensationVerification(
        compensation_id=r.id,
        citizen_id=current_user.id,
        channel=payload.channel,
        response=payload.response,
        claimed_amount_inr=payload.claimed_amount_inr,
        notes=payload.notes.strip(),
    )
    db.add(v)
    r.citizen_verification_status = "citizen_confirmed" if payload.response == "confirmed_received" else "disputed"
    record_audit(db, current_user.id, "compensation_citizen_verified", "compensation", r.compensation_code, {"response": payload.response})
    db.commit()
    db.refresh(r)
    return _serialize_comp(r, include_pii=True)
