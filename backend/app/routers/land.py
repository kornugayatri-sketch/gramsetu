"""Land acquisition transparency, records, estimator, and farmer objections APIs."""

import uuid
from collections import Counter
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth import get_current_user, get_optional_user, record_audit, require_roles
from app.database import get_db
from app.models import EvidenceFile, FarmerObjection, LandAcquisitionProject, LandRecord, User
from app.schemas import FarmerObjectionCreate, LandEstimateRequest, ObjectionUpdate
from app.services.ai_service import detect_language

router = APIRouter(prefix="/api/land-acquisition", tags=["Land Acquisition"])


@router.get("/notices")
def list_land_notices(db: Session = Depends(get_db)):
    projects = db.query(LandAcquisitionProject).order_by(LandAcquisitionProject.notification_date.desc()).all()
    results = []
    for p in projects:
        objection_count = db.query(FarmerObjection).filter(FarmerObjection.project_id == p.id).count()
        record_count = db.query(LandRecord).filter(LandRecord.project_id == p.id).count()
        results.append({
            "id": p.id,
            "project_code": p.project_code,
            "title_en": p.title_en,
            "title_te": p.title_te,
            "department": p.department,
            "description_en": p.description_en,
            "description_te": p.description_te,
            "affected_villages": p.affected_villages or [],
            "notification_number": p.notification_number,
            "notification_date": str(p.notification_date) if p.notification_date else None,
            "public_hearing_date": str(p.public_hearing_date) if p.public_hearing_date else None,
            "public_hearing_venue": p.public_hearing_venue,
            "objection_deadline": str(p.objection_deadline) if p.objection_deadline else None,
            "status": p.status,
            "total_area_acres": p.total_area_acres,
            "official_base_rate_per_acre": p.official_base_rate_per_acre,
            "rate_source_reference": p.rate_source_reference,
            "rate_verified": p.rate_verified,
            "solatium_multiplier": p.solatium_multiplier,
            "boundary_coords": p.boundary_coords or [],
            "objection_count": objection_count,
            "land_record_count": record_count,
            "is_demo_data": p.is_demo_data,
        })
    return results


@router.get("/records")
def list_land_records(
    project_id: Optional[int] = Query(default=None),
    survey_number: Optional[str] = Query(default=None),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    query = db.query(LandRecord)
    if project_id:
        query = query.filter(LandRecord.project_id == project_id)
    if survey_number:
        query = query.filter(LandRecord.survey_number.ilike(f"%{survey_number.strip()}%"))
    records = query.all()
    is_privileged = bool(current_user and current_user.role.name in {"officer", "admin"})
    results = []
    for r in records:
        item = {
            "id": r.id,
            "project_id": r.project_id,
            "village_id": r.village_id,
            "survey_number": r.survey_number,
            "land_category": r.land_category,
            "area_acres": r.area_acres,
            "is_survey_verified": r.is_survey_verified,
            "verified_valuation_inr": r.verified_valuation_inr,
            "acquisition_stage": r.acquisition_stage,
            "latitude": r.latitude,
            "longitude": r.longitude,
            "is_demo_data": r.is_demo_data,
        }
        if is_privileged or (current_user and r.owner_user_id == current_user.id):
            item["owner_name"] = r.owner.full_name if r.owner else None
        results.append(item)
    return results


@router.post("/estimate")
def estimate_land_impact(payload: LandEstimateRequest, db: Session = Depends(get_db)):
    """Farmer Land Impact Simulator. Never invents official valuation rates."""
    project = db.query(LandAcquisitionProject).filter(LandAcquisitionProject.id == payload.project_id).first() if payload.project_id else None
    matched_record = None
    if payload.survey_number:
        matched_record = db.query(LandRecord).filter(
            LandRecord.survey_number.ilike(payload.survey_number.strip())
        ).first()

    # Determine rate source — strictly refuse to fabricate official rates
    rate_per_acre: Optional[float] = None
    rate_source = ""
    rate_is_verified = False

    if payload.custom_verified_rate_per_acre:
        rate_per_acre = payload.custom_verified_rate_per_acre
        rate_source = "User-entered rate (must be verified against official SRO / Gazette guideline value)"
        rate_is_verified = False
    elif matched_record and matched_record.verified_valuation_inr and matched_record.area_acres > 0:
        rate_per_acre = matched_record.verified_valuation_inr / matched_record.area_acres
        rate_source = f"Matched demo land record (Survey {matched_record.survey_number}) — Demo Sample Rate"
        rate_is_verified = matched_record.is_survey_verified
    elif project and project.official_base_rate_per_acre:
        rate_per_acre = project.official_base_rate_per_acre
        rate_source = f"{project.rate_source_reference or 'Project notice reference'} (Demo Data)"
        rate_is_verified = project.rate_verified
    else:
        return {
            "can_calculate": False,
            "message": (
                "No verified official valuation rate is available for this selection. "
                "GRAM SETU never invents official land rates. Please enter a documented SRO / Gazette rate "
                "from your local Sub-Registrar office or land notice to simulate an indicative estimate."
            ),
            "disclaimer": "Indicative simulator only — not a guaranteed legal entitlement.",
        }

    # Category note multiplier (kept strictly transparent)
    category_label_map = {
        "agricultural_dry": "Dry Agricultural Land",
        "agricultural_wet": "Wet / Irrigated Agricultural Land",
        "residential": "Residential / Settlement Plot",
        "commercial": "Commercial Land",
    }
    base_market_value = round(payload.area_acres * rate_per_acre, 2)
    rural_factor = 1.0  # Display neutral factor unless specified by official Gazette
    multiplied_value = round(base_market_value * rural_factor, 2)
    solatium_rate = 1.0 if (project is None or project.solatium_multiplier >= 1.0) else project.solatium_multiplier
    illustrative_solatium = round(multiplied_value * solatium_rate, 2) if (project and project.solatium_multiplier > 0) else 0.0
    total_indicative = round(multiplied_value + illustrative_solatium, 2)

    return {
        "can_calculate": True,
        "area_acres": payload.area_acres,
        "survey_number": payload.survey_number or None,
        "land_category": category_label_map.get(payload.land_category, payload.land_category),
        "rate_per_acre_inr": round(rate_per_acre, 2),
        "rate_source": rate_source,
        "rate_is_verified_demo": rate_is_verified,
        "breakdown": {
            "base_land_value_inr": base_market_value,
            "multiplier_factor_applied": rural_factor,
            "solatium_illustrative_inr": illustrative_solatium,
            "total_indicative_estimate_inr": total_indicative,
        },
        "is_demo_data": True,
        "disclaimer": (
            "IMPORTANT: This is an INDICATIVE ESTIMATE for farmer awareness only — NOT a guaranteed legal entitlement "
            "or final compensation award. Actual compensation depends on official Land Acquisition Officer (LAO) "
            "verification, applicable state/central rules (e.g., RFCTLARR Act 2013), structures, trees, and Gazette notifications."
        ),
    }


@router.get("/objections")
def list_objections(
    project_id: Optional[int] = Query(default=None),
    issue_group: Optional[str] = Query(default=None),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    query = db.query(FarmerObjection)
    if project_id:
        query = query.filter(FarmerObjection.project_id == project_id)
    if issue_group:
        query = query.filter(FarmerObjection.issue_group == issue_group)
    objections = query.order_by(FarmerObjection.created_at.desc()).all()
    is_privileged = bool(current_user and current_user.role.name in {"officer", "admin"})

    group_counts = Counter(o.issue_group for o in objections)
    items = []
    for o in objections:
        include_pii = bool(is_privileged or (current_user and o.farmer_id == current_user.id))
        ev_count = db.query(EvidenceFile).filter(EvidenceFile.entity_type == "objection", EvidenceFile.entity_id == o.id).count()
        entry = {
            "id": o.id,
            "objection_code": o.objection_code,
            "project_id": o.project_id,
            "project_title_en": o.project.title_en if o.project else None,
            "project_title_te": o.project.title_te if o.project else None,
            "survey_number": o.survey_number,
            "issue_group": o.issue_group,
            "summary": o.summary,
            "details": o.details,
            "language": o.language,
            "source_channel": o.source_channel,
            "status": o.status,
            "officer_notes": o.officer_notes,
            "evidence_count": ev_count,
            "is_demo_data": o.is_demo_data,
            "created_at": o.created_at.isoformat() if o.created_at else None,
        }
        if include_pii and o.farmer:
            entry["farmer_name"] = o.farmer.full_name
            entry["farmer_phone"] = o.farmer.phone
        items.append(entry)

    return {
        "total_objections": len(items),
        "issue_group_summary": [{"issue_group": k, "count": v} for k, v in group_counts.most_common()],
        "objections": items,
        "governance_note": "All individual submissions and evidence are preserved. AI never automatically rejects objections or makes legal decisions.",
    }


@router.post("/objections", status_code=status.HTTP_201_CREATED)
def submit_objection(
    payload: FarmerObjectionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(LandAcquisitionProject).filter(LandAcquisitionProject.id == payload.project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Land acquisition project not found.")

    code = f"OBJ-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:4].upper()}"
    obj = FarmerObjection(
        objection_code=code,
        project_id=payload.project_id,
        farmer_id=current_user.id,
        survey_number=payload.survey_number.strip(),
        issue_group=payload.issue_group,
        summary=payload.summary.strip(),
        details=payload.details.strip(),
        language=payload.language or detect_language(payload.details),
        source_channel=payload.source_channel,
        status="submitted",
        is_demo_data=False,
    )
    db.add(obj)
    db.flush()
    record_audit(db, current_user.id, "farmer_objection_submitted", "farmer_objection", code, {"project_id": payload.project_id, "group": payload.issue_group})
    db.commit()
    db.refresh(obj)
    return {
        "id": obj.id,
        "objection_code": obj.objection_code,
        "project_id": obj.project_id,
        "survey_number": obj.survey_number,
        "issue_group": obj.issue_group,
        "summary": obj.summary,
        "status": obj.status,
        "created_at": obj.created_at.isoformat() if obj.created_at else None,
        "message": "Your objection has been preserved for human review. No automated legal decision is made.",
    }


@router.put("/objections/{objection_id}")
def update_objection(
    objection_id: int,
    payload: ObjectionUpdate,
    officer: User = Depends(require_roles("officer", "admin")),
    db: Session = Depends(get_db),
):
    obj = db.query(FarmerObjection).filter(FarmerObjection.id == objection_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Objection not found.")
    obj.status = payload.status
    obj.officer_notes = payload.officer_notes.strip()
    record_audit(db, officer.id, "farmer_objection_updated", "farmer_objection", obj.objection_code, {"status": payload.status})
    db.commit()
    db.refresh(obj)
    return {
        "id": obj.id,
        "objection_code": obj.objection_code,
        "status": obj.status,
        "officer_notes": obj.officer_notes,
    }
