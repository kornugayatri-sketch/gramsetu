"""Pydantic schemas for GRAM SETU REST APIs."""

from datetime import date, datetime
from typing import Any, List, Optional
from pydantic import BaseModel, Field


# --- Auth & Users ---
class LoginRequest(BaseModel):
    identifier: Optional[str] = Field(default=None, max_length=160)  # phone or email
    phone: Optional[str] = Field(default=None, max_length=20)  # backward-compatible alias
    password: str = Field(..., min_length=4, max_length=128)


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., min_length=16, max_length=256)


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = Field(default=None, max_length=256)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=4, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=10, max_length=20)
    email: Optional[str] = Field(default=None, max_length=160)
    password: str = Field(..., min_length=8, max_length=128)
    village_id: Optional[int] = None
    ward_number: Optional[int] = Field(default=1, ge=1, le=30)
    preferred_language: str = Field(default="te")
    voice_call_consent: bool = False
    sms_consent: bool = True


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    ward_number: Optional[int] = Field(default=None, ge=1, le=30)
    preferred_language: Optional[str] = None
    voice_call_consent: Optional[bool] = None
    sms_consent: Optional[bool] = None
    whatsapp_consent: Optional[bool] = None


class UserOut(BaseModel):
    id: int
    full_name: str
    phone: str
    role: str
    role_display_en: str
    role_display_te: str
    village_id: Optional[int]
    village_name_en: Optional[str] = None
    village_name_te: Optional[str] = None
    ward_number: Optional[int]
    preferred_language: str
    voice_call_consent: bool
    sms_consent: bool
    whatsapp_consent: bool
    is_demo_account: bool

    class Config:
        from_attributes = True


# --- Complaints ---
class ComplaintCreate(BaseModel):
    category: Optional[str] = None  # If omitted, AI auto-classifies
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=5, max_length=3000)
    language: str = Field(default="te")
    ward_number: int = Field(..., ge=1, le=30)
    landmark: str = Field(default="", max_length=200)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    source_channel: str = Field(default="web")
    offline_client_id: Optional[str] = None


class ComplaintStatusUpdate(BaseModel):
    status: str  # registered, assigned, in_progress, resolved_pending_verification, reopened
    remark: str = Field(default="", max_length=1000)
    assign_staff_name: Optional[str] = None
    assign_department: Optional[str] = None
    priority: Optional[str] = None


class ComplaintVerifyRequest(BaseModel):
    response: str = Field(..., pattern="^(yes_resolved|no_unresolved|need_help)$")
    feedback: str = Field(default="", max_length=1000)
    channel: str = Field(default="web")


# --- Land Acquisition & Objections ---
class FarmerObjectionCreate(BaseModel):
    project_id: int
    survey_number: str = Field(default="", max_length=60)
    issue_group: str = Field(
        ...,
        pattern="^(compensation_concerns|valuation_dispute|livelihood_impact|access_road|missing_notification|survey_discrepancy)$",
    )
    summary: str = Field(..., min_length=4, max_length=240)
    details: str = Field(..., min_length=8, max_length=3000)
    language: str = Field(default="te")
    source_channel: str = Field(default="web")


class ObjectionUpdate(BaseModel):
    status: str = Field(..., pattern="^(submitted|under_review|hearing_listed|officer_responded)$")
    officer_notes: str = Field(default="", max_length=1500)


class LandEstimateRequest(BaseModel):
    project_id: Optional[int] = None
    village_id: Optional[int] = None
    survey_number: Optional[str] = ""
    area_acres: float = Field(..., gt=0, le=500)
    land_category: str = Field(default="agricultural_dry")
    custom_verified_rate_per_acre: Optional[float] = Field(default=None, gt=0)


# --- Compensation ---
class CompensationOfficerUpdate(BaseModel):
    recorded_paid_amount_inr: float = Field(..., ge=0)
    payment_date: Optional[date] = None
    payment_reference: Optional[str] = None
    officer_status: str = Field(..., pattern="^(pending|partial_paid|marked_paid)$")


class CompensationVerifyRequest(BaseModel):
    response: str = Field(..., pattern="^(confirmed_received|disputed_amount|not_received)$")
    claimed_amount_inr: Optional[float] = Field(default=None, ge=0)
    notes: str = Field(default="", max_length=1000)
    channel: str = Field(default="web")


# --- Announcements ---
class AnnouncementCreate(BaseModel):
    category: str = Field(..., max_length=50)
    title_en: str = Field(..., min_length=3, max_length=200)
    title_te: str = Field(..., min_length=3, max_length=200)
    body_en: str = Field(..., min_length=5)
    body_te: str = Field(..., min_length=5)
    event_date: Optional[date] = None
    priority: str = Field(default="normal")


# --- Voice Agent ---
class VoiceToolRequest(BaseModel):
    tool_name: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    confirmed: bool = False


class VoiceChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)
    language: str = Field(default="te")
    conversation_history: List[dict[str, Any]] = Field(default_factory=list)
    pending_action: Optional[dict[str, Any]] = None


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1500)
    language: str = Field(default="te")
