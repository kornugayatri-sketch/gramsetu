"""Government schemes, public announcements, notifications, and Community Evidence Vault APIs."""

import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.auth import get_current_user, record_audit, require_roles
from app.config import UPLOAD_DIR
from app.database import get_db
from app.models import Announcement, EvidenceFile, Notification, Scheme, User
from app.schemas import AnnouncementCreate

router = APIRouter(prefix="/api", tags=["Schemes, Notifications & Evidence"])

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".pdf", ".wav", ".mp3", ".webm", ".ogg", ".txt", ".doc", ".docx"}
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB


@router.get("/schemes")
def list_schemes(category: Optional[str] = Query(default=None), search: Optional[str] = Query(default=None), db: Session = Depends(get_db)):
    query = db.query(Scheme)
    if category:
        query = query.filter(Scheme.category == category)
    if search:
        s = f"%{search.strip()}%"
        query = query.filter((Scheme.name_en.ilike(s)) | (Scheme.name_te.ilike(s)) | (Scheme.summary_en.ilike(s)))
    schemes = query.all()
    return [
        {
            "id": s.id,
            "code": s.code,
            "name_en": s.name_en,
            "name_te": s.name_te,
            "category": s.category,
            "level": s.level,
            "summary_en": s.summary_en,
            "summary_te": s.summary_te,
            "eligibility_en": s.eligibility_en,
            "eligibility_te": s.eligibility_te,
            "required_documents": s.required_documents or [],
            "application_process_en": s.application_process_en,
            "application_process_te": s.application_process_te,
            "deadline_note": s.deadline_note,
            "official_source_url": s.official_source_url,
            "official_source_name": s.official_source_name,
            "last_verified_date": str(s.last_verified_date) if s.last_verified_date else None,
            "is_demo_data": s.is_demo_data,
        }
        for s in schemes
    ]


@router.get("/announcements")
def list_announcements(category: Optional[str] = Query(default=None), db: Session = Depends(get_db)):
    query = db.query(Announcement)
    if category:
        query = query.filter(Announcement.category == category)
    items = query.order_by(Announcement.created_at.desc()).all()
    return [
        {
            "id": a.id,
            "village_id": a.village_id,
            "category": a.category,
            "title_en": a.title_en,
            "title_te": a.title_te,
            "body_en": a.body_en,
            "body_te": a.body_te,
            "event_date": str(a.event_date) if a.event_date else None,
            "priority": a.priority,
            "is_demo_data": a.is_demo_data,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in items
    ]


@router.post("/announcements", status_code=201)
def create_announcement(
    payload: AnnouncementCreate,
    officer: User = Depends(require_roles("officer", "admin")),
    db: Session = Depends(get_db),
):
    village_id = officer.village_id or 1
    ann = Announcement(
        village_id=village_id,
        category=payload.category,
        title_en=payload.title_en.strip(),
        title_te=payload.title_te.strip(),
        body_en=payload.body_en.strip(),
        body_te=payload.body_te.strip(),
        event_date=payload.event_date,
        priority=payload.priority,
        published_by_id=officer.id,
        is_demo_data=False,
    )
    db.add(ann)
    db.flush()
    # Fan out to consenting users (respecting voice_call_consent & sms_consent; never claiming provider delivered)
    citizens = db.query(User).filter(User.village_id == village_id).all()
    for u in citizens:
        channel = "voice_call" if u.voice_call_consent else ("sms" if u.sms_consent else "in_app")
        delivery_status = "awaiting_provider" if channel in {"voice_call", "sms"} else "in_app_ready"
        db.add(Notification(
            user_id=u.id,
            category=payload.category,
            title_en=payload.title_en.strip(),
            title_te=payload.title_te.strip(),
            message_en=payload.body_en.strip(),
            message_te=payload.body_te.strip(),
            channel=channel,
            delivery_status=delivery_status,
            related_entity_type="announcement",
            related_entity_id=ann.id,
        ))
    record_audit(db, officer.id, "announcement_published", "announcement", str(ann.id), {"notified_users": len(citizens)})
    db.commit()
    return {"id": ann.id, "title_en": ann.title_en, "notified_users": len(citizens), "delivery_note": "External SMS/voice calls queued as awaiting_provider until gateway confirms delivery."}


@router.get("/notifications")
def list_my_notifications(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(80)
        .all()
    )
    return [
        {
            "id": n.id,
            "category": n.category,
            "title_en": n.title_en,
            "title_te": n.title_te,
            "message_en": n.message_en,
            "message_te": n.message_te,
            "channel": n.channel,
            "delivery_status": n.delivery_status,
            "is_read": n.is_read,
            "related_entity_type": n.related_entity_type,
            "related_entity_id": n.related_entity_id,
            "created_at": n.created_at.isoformat() if n.created_at else None,
        }
        for n in items
    ]


@router.put("/notifications/{notif_id}/read")
def mark_notification_read(notif_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.query(Notification).filter(Notification.id == notif_id, Notification.user_id == current_user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.is_read = True
    db.commit()
    return {"id": n.id, "is_read": True}


@router.post("/evidence", status_code=201)
async def upload_evidence(
    entity_type: str = Form(...),
    entity_id: int = Form(...),
    file_type: str = Form(default="image"),
    officer_remark: str = Form(default=""),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if entity_type not in {"complaint", "objection", "compensation"}:
        raise HTTPException(status_code=400, detail="Invalid entity_type.")
    original_name = Path(file.filename or "evidence.bin").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}")

    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds 10 MB limit.")

    safe_stem = re.sub(r"[^A-Za-z0-9_-]", "_", Path(original_name).stem)[:40]
    stored_name = f"{uuid.uuid4().hex[:12]}_{safe_stem}{ext}"
    dest = UPLOAD_DIR / stored_name
    dest.write_bytes(content)

    ev = EvidenceFile(
        entity_type=entity_type,
        entity_id=entity_id,
        uploaded_by_id=current_user.id,
        file_name=original_name,
        stored_path=stored_name,
        file_type=file_type,
        mime_type=file.content_type or "application/octet-stream",
        size_bytes=len(content),
        latitude=latitude,
        longitude=longitude,
        officer_remark=officer_remark.strip(),
        visibility="restricted",
    )
    db.add(ev)
    record_audit(db, current_user.id, "evidence_uploaded", entity_type, str(entity_id), {"file_name": original_name, "size": len(content)})
    db.commit()
    db.refresh(ev)
    return {
        "id": ev.id,
        "entity_type": ev.entity_type,
        "entity_id": ev.entity_id,
        "file_name": ev.file_name,
        "file_type": ev.file_type,
        "size_bytes": ev.size_bytes,
        "created_at": ev.created_at.isoformat() if ev.created_at else None,
    }


@router.get("/evidence/{entity_type}/{entity_id}")
def list_evidence(entity_type: str, entity_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    files = (
        db.query(EvidenceFile)
        .filter(EvidenceFile.entity_type == entity_type, EvidenceFile.entity_id == entity_id)
        .order_by(EvidenceFile.created_at.desc())
        .all()
    )
    return [
        {
            "id": f.id,
            "file_name": f.file_name,
            "file_type": f.file_type,
            "mime_type": f.mime_type,
            "size_bytes": f.size_bytes,
            "latitude": f.latitude,
            "longitude": f.longitude,
            "officer_remark": f.officer_remark,
            "visibility": f.visibility,
            "created_at": f.created_at.isoformat() if f.created_at else None,
            "download_url": f"/api/evidence/file/{f.id}",
        }
        for f in files
    ]


@router.get("/evidence/file/{evidence_id}")
def download_evidence(evidence_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ev = db.query(EvidenceFile).filter(EvidenceFile.id == evidence_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence file not found.")
    file_path = UPLOAD_DIR / ev.stored_path
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Stored file not found.")
    return FileResponse(path=str(file_path), media_type=ev.mime_type, filename=ev.file_name)
