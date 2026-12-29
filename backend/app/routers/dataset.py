"""Dataset management & CSV/JSON importer for real Andhra Pradesh public records."""

import csv
import io
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.auth import record_audit, require_roles
from app.data.ap_real_dataset import AP_28_DISTRICTS, AP_REAL_SCHEMES, AP_REAL_VILLAGES
from app.database import get_db
from app.models import LandRecord, Scheme, User, Village

router = APIRouter(prefix="/api/dataset", tags=["Real AP Dataset & Importer"])


def load_ap_real_records(db: Session) -> dict[str, int]:
    """Idempotently insert verified AP Gram Panchayats and AP State Schemes."""
    villages_added = 0
    schemes_added = 0

    for v in AP_REAL_VILLAGES:
        if not db.query(Village).filter(Village.code == v["code"]).first():
            db.add(Village(**v, is_demo_data=False))
            villages_added += 1

    for s in AP_REAL_SCHEMES:
        if not db.query(Scheme).filter(Scheme.code == s["code"]).first():
            db.add(Scheme(**s))
            schemes_added += 1

    db.flush()
    return {"villages_added": villages_added, "schemes_added": schemes_added}


@router.get("/ap-districts")
def get_ap_districts(db: Session = Depends(get_db)):
    ap_villages = db.query(Village).filter(Village.state == "Andhra Pradesh").all()
    ap_schemes = db.query(Scheme).filter(Scheme.is_demo_data.is_(False)).all()
    return {
        "total_districts": len(AP_28_DISTRICTS),
        "districts": AP_28_DISTRICTS,
        "loaded_ap_villages": [
            {
                "id": v.id,
                "code": v.code,
                "name_en": v.name_en,
                "name_te": v.name_te,
                "mandal": v.mandal,
                "district": v.district,
            }
            for v in ap_villages
        ],
        "loaded_verified_schemes_count": len(ap_schemes),
        "official_sources": [
            {"name": "Local Government Directory (LGD)", "url": "https://lgdirectory.gov.in"},
            {"name": "AP State Portal", "url": "https://www.ap.gov.in"},
            {"name": "AP NTR Bharosa Pensions", "url": "https://sspensions.ap.gov.in"},
            {"name": "Annadata Sukhibhava", "url": "https://annadathasukhibhava.ap.gov.in"},
            {"name": "Deepam 2.0 Status", "url": "https://bm-sgsw.ap.gov.in"},
        ],
    }


@router.post("/load-ap-real")
def trigger_load_ap_real(
    user: User = Depends(require_roles("admin", "officer")),
    db: Session = Depends(get_db),
):
    counts = load_ap_real_records(db)
    record_audit(db, user.id, "load_ap_real_dataset", "dataset", "ap_real", counts)
    db.commit()
    return {
        "status": "ok",
        **counts,
        "message": f"Verified AP dataset synced ({counts['villages_added']} new AP villages, {counts['schemes_added']} new AP schemes).",
    }


@router.post("/import-csv")
async def import_csv_dataset(
    target: str = Form(...),  # villages, schemes, land_records
    file: UploadFile = File(...),
    project_id: Optional[int] = Form(default=1),
    user: User = Depends(require_roles("admin", "officer")),
    db: Session = Depends(get_db),
):
    """Import real CSV rows (e.g. from data.gov.in or lgdirectory.gov.in) into GRAM SETU."""
    if target not in {"villages", "schemes", "land_records"}:
        raise HTTPException(status_code=400, detail="target must be one of: villages, schemes, land_records.")

    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="CSV file must be UTF-8 encoded.")

    reader = csv.DictReader(io.StringIO(text))
    inserted = 0
    skipped = 0

    if target == "villages":
        for row in reader:
            code = (row.get("code") or row.get("lgd_code") or "").strip()
            name_en = (row.get("name_en") or row.get("village_name") or "").strip()
            mandal = (row.get("mandal") or row.get("subdistrict") or "").strip()
            district = (row.get("district") or "").strip()
            if not (code and name_en and mandal and district):
                skipped += 1
                continue
            if db.query(Village).filter(Village.code == code).first():
                skipped += 1
                continue
            db.add(Village(
                code=code,
                name_en=name_en,
                name_te=(row.get("name_te") or name_en).strip(),
                mandal=mandal,
                district=district,
                state=(row.get("state") or "Andhra Pradesh").strip(),
                total_wards=int(row.get("total_wards") or 8),
                population=int(row.get("population") or 3000),
                center_lat=float(row["center_lat"]) if row.get("center_lat") else 16.5062,
                center_lng=float(row["center_lng"]) if row.get("center_lng") else 80.6480,
                is_demo_data=False,
            ))
            inserted += 1

    elif target == "schemes":
        for row in reader:
            code = (row.get("code") or "").strip()
            name_en = (row.get("name_en") or "").strip()
            url = (row.get("official_source_url") or "").strip()
            if not (code and name_en and url):
                skipped += 1
                continue
            if db.query(Scheme).filter(Scheme.code == code).first():
                skipped += 1
                continue
            docs = [d.strip() for d in (row.get("required_documents") or "Aadhaar Card").split("|") if d.strip()]
            db.add(Scheme(
                code=code,
                name_en=name_en,
                name_te=(row.get("name_te") or name_en).strip(),
                category=(row.get("category") or "welfare").strip(),
                level=(row.get("level") or "State (AP)").strip(),
                summary_en=(row.get("summary_en") or name_en).strip(),
                summary_te=(row.get("summary_te") or name_en).strip(),
                eligibility_en=(row.get("eligibility_en") or "Check official portal.").strip(),
                eligibility_te=(row.get("eligibility_te") or "అధికారిక పోర్టల్‌లో తనిఖీ చేయండి.").strip(),
                required_documents=docs,
                application_process_en=(row.get("application_process_en") or "Apply via Grama Sachivalayam.").strip(),
                application_process_te=(row.get("application_process_te") or "గ్రామ సచివాలయం ద్వారా దరఖాస్తు చేయండి.").strip(),
                deadline_note=(row.get("deadline_note") or "Check official portal").strip(),
                official_source_url=url,
                official_source_name=(row.get("official_source_name") or "Official Portal").strip(),
                last_verified_date=date.today(),
                is_demo_data=False,
            ))
            inserted += 1

    elif target == "land_records":
        default_village = db.query(Village).first()
        for row in reader:
            survey = (row.get("survey_number") or "").strip()
            area = row.get("area_acres")
            if not (survey and area):
                skipped += 1
                continue
            db.add(LandRecord(
                project_id=project_id or 1,
                village_id=int(row.get("village_id") or (default_village.id if default_village else 1)),
                survey_number=survey,
                land_category=(row.get("land_category") or "agricultural_dry").strip(),
                area_acres=float(area),
                is_survey_verified=str(row.get("is_survey_verified", "false")).lower() == "true",
                verified_valuation_inr=float(row["verified_valuation_inr"]) if row.get("verified_valuation_inr") else None,
                acquisition_stage=(row.get("acquisition_stage") or "notified").strip(),
                is_demo_data=False,
            ))
            inserted += 1

    record_audit(db, user.id, "csv_dataset_imported", "dataset", target, {"inserted": inserted, "skipped": skipped, "file": file.filename})
    db.commit()
    return {"status": "ok", "target": target, "inserted": inserted, "skipped": skipped}
