"""Secure password hashing, JWT access/refresh tokens, brute-force protection & RBAC."""

import base64
import hashlib
import hmac
import json
import re
import secrets
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    JWT_SECRET,
    LOGIN_LOCKOUT_MINUTES,
    MAX_FAILED_LOGIN_ATTEMPTS,
    REFRESH_TOKEN_EXPIRE_DAYS,
)
from app.database import get_db
from app.models import AuditLog, RefreshToken, User

bearer_scheme = HTTPBearer(auto_error=False)

# In-memory failed login tracker: key -> [timestamps]
_failed_attempts: dict[str, list[float]] = defaultdict(list)


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def hash_password(password: str) -> str:
    """Hash a password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_hex(16)
    iterations = 120_000
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), iterations)
    return f"pbkdf2_sha256${iterations}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify password against stored PBKDF2 hash in constant time."""
    try:
        algo, iter_str, salt, expected_hex = stored_hash.split("$")
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), int(iter_str))
        return hmac.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


def validate_password_strength(password: str) -> None:
    """Enforce strong password policy on registration and password changes."""
    if len(password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters long.")
    if not re.search(r"[A-Za-z]", password):
        raise HTTPException(status_code=400, detail="Password must contain at least one letter.")
    if not re.search(r"\d", password):
        raise HTTPException(status_code=400, detail="Password must contain at least one number.")


def validate_phone(phone: str) -> str:
    cleaned = re.sub(r"[\s\-()]", "", phone.strip())
    if cleaned.startswith("+91") and len(cleaned) == 13:
        cleaned = cleaned[3:]
    if not re.fullmatch(r"\d{10}", cleaned):
        raise HTTPException(status_code=400, detail="Please enter a valid 10-digit mobile number.")
    return cleaned


def _prune_attempts(key: str) -> list[float]:
    cutoff = time.time() - LOGIN_LOCKOUT_MINUTES * 60
    attempts = [ts for ts in _failed_attempts.get(key, []) if ts >= cutoff]
    _failed_attempts[key] = attempts
    return attempts


def check_login_lockout(key: str) -> None:
    attempts = _prune_attempts(key)
    if len(attempts) >= MAX_FAILED_LOGIN_ATTEMPTS:
        remaining_sec = int(max(1, (attempts[0] + LOGIN_LOCKOUT_MINUTES * 60) - time.time()))
        remaining_min = max(1, (remaining_sec + 59) // 60)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed login attempts. Account temporarily locked — try again in {remaining_min} minute(s).",
        )


def record_failed_login(key: str) -> int:
    attempts = _prune_attempts(key)
    attempts.append(time.time())
    _failed_attempts[key] = attempts
    return max(0, MAX_FAILED_LOGIN_ATTEMPTS - len(attempts))


def clear_failed_logins(key: str) -> None:
    _failed_attempts.pop(key, None)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_access_token(user_id: int, role_name: str, expires_minutes: int = ACCESS_TOKEN_EXPIRE_MINUTES) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    now = int(time.time())
    payload = {
        "sub": str(user_id),
        "role": role_name,
        "type": "access",
        "iat": now,
        "exp": now + expires_minutes * 60,
        "jti": secrets.token_hex(8),
    }
    signing_input = (
        f"{_b64url_encode(json.dumps(header, separators=(',', ':')).encode())}."
        f"{_b64url_encode(json.dumps(payload, separators=(',', ':')).encode())}"
    )
    signature = hmac.new(JWT_SECRET.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256).digest()
    return f"{signing_input}.{_b64url_encode(signature)}"


def issue_refresh_token(db: Session, user_id: int, user_agent: str = "") -> str:
    raw_token = secrets.token_urlsafe(48)
    expires = datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    db.add(RefreshToken(
        user_id=user_id,
        token_hash=hash_token(raw_token),
        expires_at=expires,
        revoked=False,
        user_agent=user_agent[:240],
    ))
    return raw_token


def revoke_refresh_token(db: Session, raw_token: str) -> None:
    if not raw_token:
        return
    t = db.query(RefreshToken).filter(RefreshToken.token_hash == hash_token(raw_token)).first()
    if t:
        t.revoked = True


def revoke_all_user_tokens(db: Session, user_id: int) -> None:
    db.query(RefreshToken).filter(RefreshToken.user_id == user_id, RefreshToken.revoked.is_(False)).update({"revoked": True})


def decode_access_token(token: str) -> dict:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Invalid token format")
        signing_input = f"{parts[0]}.{parts[1]}"
        expected_sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256).digest()
        actual_sig = _b64url_decode(parts[2])
        if not hmac.compare_digest(expected_sig, actual_sig):
            raise ValueError("Invalid token signature")
        payload = json.loads(_b64url_decode(parts[1]).decode("utf-8"))
        if payload.get("type") not in (None, "access"):
            raise ValueError("Invalid token type")
        if payload.get("exp", 0) < int(time.time()):
            raise ValueError("Token expired")
        return payload
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired authentication token: {exc}",
        )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    payload = decode_access_token(credentials.credentials)
    user_id = int(payload["sub"])
    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")
    return user


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[User]:
    if not credentials or not credentials.credentials:
        return None
    try:
        payload = decode_access_token(credentials.credentials)
        return db.query(User).filter(User.id == int(payload["sub"]), User.is_active.is_(True)).first()
    except HTTPException:
        return None


def require_roles(*allowed_roles: str):
    """Dependency enforcing role-based access control."""
    def _checker(current_user: User = Depends(get_current_user)) -> User:
        role_name = current_user.role.name if current_user.role else ""
        if role_name not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required role: {', '.join(allowed_roles)}",
            )
        return current_user
    return _checker


def record_audit(db: Session, actor_id: Optional[int], action: str, entity_type: str, entity_id: str, details: dict | None = None):
    log = AuditLog(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=details or {},
    )
    db.add(log)
