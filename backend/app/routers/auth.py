"""Authentication, refresh rotation, logout revocation, password management & RBAC endpoints."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.auth import (
    check_login_lockout,
    clear_failed_logins,
    create_access_token,
    get_current_user,
    hash_password,
    hash_token,
    issue_refresh_token,
    record_audit,
    record_failed_login,
    require_roles,
    revoke_all_user_tokens,
    revoke_refresh_token,
    validate_password_strength,
    validate_phone,
    verify_password,
)
from app.config import ACCESS_TOKEN_EXPIRE_MINUTES
from app.database import get_db
from app.models import RefreshToken, Role, User, Village
from app.schemas import (
    ChangePasswordRequest,
    LoginRequest,
    LogoutRequest,
    RefreshTokenRequest,
    RegisterRequest,
    UserProfileUpdate,
)

router = APIRouter(prefix="/api/auth", tags=["Auth"])


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "phone": user.phone,
        "email": user.email,
        "role": user.role.name if user.role else "citizen",
        "role_display_en": user.role.display_name_en if user.role else "Citizen / Farmer",
        "role_display_te": user.role.display_name_te if user.role else "పౌరుడు / రైతు",
        "village_id": user.village_id,
        "village_name_en": user.village.name_en if user.village else None,
        "village_name_te": user.village.name_te if user.village else None,
        "ward_number": user.ward_number,
        "preferred_language": user.preferred_language,
        "voice_call_consent": user.voice_call_consent,
        "sms_consent": user.sms_consent,
        "whatsapp_consent": user.whatsapp_consent,
        "is_demo_account": user.is_demo_account,
    }


def _issue_session(db: Session, user: User, user_agent: str = "") -> dict:
    access_token = create_access_token(user.id, user.role.name)
    refresh_token = issue_refresh_token(db, user.id, user_agent=user_agent)
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "expires_in": ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": serialize_user(user),
    }


@router.get("/villages")
def list_villages(db: Session = Depends(get_db)):
    villages = db.query(Village).all()
    return [
        {
            "id": v.id,
            "code": v.code,
            "name_en": v.name_en,
            "name_te": v.name_te,
            "mandal": v.mandal,
            "district": v.district,
            "state": v.state,
            "total_wards": v.total_wards,
            "population": v.population,
            "center_lat": v.center_lat,
            "center_lng": v.center_lng,
            "is_demo_data": v.is_demo_data,
        }
        for v in villages
    ]


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    phone = validate_phone(payload.phone)
    validate_password_strength(payload.password)
    email = payload.email.strip().lower() if payload.email and payload.email.strip() else None

    if db.query(User).filter(User.phone == phone).first():
        raise HTTPException(status_code=400, detail="An account with this mobile number already exists.")
    if email and db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="An account with this email address already exists.")

    # Self-registration is strictly citizen-only; officer/admin roles require admin assignment
    role = db.query(Role).filter(Role.name == "citizen").first()
    if not role:
        raise HTTPException(status_code=500, detail="Default citizen role not initialized.")

    village = db.query(Village).filter(Village.id == payload.village_id).first() if payload.village_id else db.query(Village).first()
    user = User(
        full_name=payload.full_name.strip(),
        phone=phone,
        email=email,
        password_hash=hash_password(payload.password),
        role_id=role.id,
        village_id=village.id if village else None,
        ward_number=payload.ward_number or 1,
        preferred_language=payload.preferred_language if payload.preferred_language in {"te", "en"} else "te",
        voice_call_consent=payload.voice_call_consent,
        sms_consent=payload.sms_consent,
        is_demo_account=False,
    )
    db.add(user)
    db.flush()
    session = _issue_session(db, user, user_agent=request.headers.get("user-agent", ""))
    record_audit(db, user.id, "user_register", "user", str(user.id), {"role": role.name})
    db.commit()
    return session


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    raw_identifier = (payload.identifier or payload.phone or "").strip()
    if not raw_identifier:
        raise HTTPException(status_code=400, detail="Mobile number or email is required.")

    # Normalize identifier
    lock_key = raw_identifier.lower()
    check_login_lockout(lock_key)

    user = (
        db.query(User)
        .filter(
            User.is_active.is_(True),
            or_(User.phone == raw_identifier, User.email == raw_identifier.lower()),
        )
        .first()
    )
    if not user or not verify_password(payload.password, user.password_hash):
        remaining = record_failed_login(lock_key)
        record_audit(db, user.id if user else None, "login_failed", "user", lock_key, {"remaining_attempts": remaining})
        db.commit()
        if remaining == 0:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed login attempts. Account temporarily locked for 5 minutes.",
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid mobile/email or password. {remaining} attempt(s) remaining before temporary lockout.",
        )

    clear_failed_logins(lock_key)
    session = _issue_session(db, user, user_agent=request.headers.get("user-agent", ""))
    record_audit(db, user.id, "user_login", "user", str(user.id), {"role": user.role.name})
    db.commit()
    return session


@router.post("/refresh")
def refresh_session(payload: RefreshTokenRequest, request: Request, db: Session = Depends(get_db)):
    token_rec = (
        db.query(RefreshToken)
        .filter(RefreshToken.token_hash == hash_token(payload.refresh_token))
        .first()
    )
    now = datetime.now(timezone.utc)
    if not token_rec or token_rec.revoked:
        raise HTTPException(status_code=401, detail="Refresh token invalid or revoked. Please sign in again.")
    exp = token_rec.expires_at.replace(tzinfo=timezone.utc) if token_rec.expires_at.tzinfo is None else token_rec.expires_at
    if exp <= now:
        token_rec.revoked = True
        db.commit()
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")

    user = db.query(User).filter(User.id == token_rec.user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=401, detail="User account inactive.")

    # Rotate refresh token (revoke old one, issue fresh pair)
    token_rec.revoked = True
    session = _issue_session(db, user, user_agent=request.headers.get("user-agent", ""))
    db.commit()
    return session


@router.post("/logout")
def logout(payload: LogoutRequest, db: Session = Depends(get_db)):
    if payload.refresh_token:
        revoke_refresh_token(db, payload.refresh_token)
        db.commit()
    return {"status": "logged_out", "message": "Session revoked successfully."}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if payload.current_password == payload.new_password:
        raise HTTPException(status_code=400, detail="New password must be different from your current password.")
    validate_password_strength(payload.new_password)

    current_user.password_hash = hash_password(payload.new_password)
    revoke_all_user_tokens(db, current_user.id)
    record_audit(db, current_user.id, "password_changed", "user", str(current_user.id))
    db.commit()
    return {"status": "ok", "message": "Password updated and all previous sessions revoked. Please sign in again."}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)


@router.put("/me")
def update_me(payload: UserProfileUpdate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.ward_number is not None:
        current_user.ward_number = payload.ward_number
    if payload.preferred_language in {"te", "en"}:
        current_user.preferred_language = payload.preferred_language
    if payload.voice_call_consent is not None:
        current_user.voice_call_consent = payload.voice_call_consent
    if payload.sms_consent is not None:
        current_user.sms_consent = payload.sms_consent
    if payload.whatsapp_consent is not None:
        current_user.whatsapp_consent = payload.whatsapp_consent
    record_audit(db, current_user.id, "profile_updated", "user", str(current_user.id))
    db.commit()
    db.refresh(current_user)
    return serialize_user(current_user)


@router.get("/users")
def list_users(admin: User = Depends(require_roles("admin")), db: Session = Depends(get_db)):
    users = db.query(User).order_by(User.id.asc()).all()
    return [serialize_user(u) for u in users]
