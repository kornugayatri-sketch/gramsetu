"""SQLAlchemy ORM models for all GRAM SETU entities."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Role(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), unique=True, nullable=False, index=True)  # citizen, officer, admin
    display_name_en = Column(String(100), nullable=False)
    display_name_te = Column(String(100), nullable=False)
    description = Column(Text, default="")

    users = relationship("User", back_populates="role")


class Village(Base):
    __tablename__ = "villages"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(40), unique=True, nullable=False, index=True)
    name_en = Column(String(120), nullable=False)
    name_te = Column(String(120), nullable=False)
    mandal = Column(String(120), nullable=False)
    district = Column(String(120), nullable=False)
    state = Column(String(80), default="Telangana")
    total_wards = Column(Integer, default=8)
    population = Column(Integer, default=4200)
    center_lat = Column(Float, default=17.1372)
    center_lng = Column(Float, default=79.6248)
    is_demo_data = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    users = relationship("User", back_populates="village")
    complaints = relationship("Complaint", back_populates="village")
    clusters = relationship("ComplaintCluster", back_populates="village")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    phone = Column(String(20), unique=True, nullable=False, index=True)
    email = Column(String(160), unique=True, nullable=True)
    password_hash = Column(String(256), nullable=False)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False)
    village_id = Column(Integer, ForeignKey("villages.id"), nullable=True)
    ward_number = Column(Integer, nullable=True)
    preferred_language = Column(String(10), default="te")  # te, en
    voice_call_consent = Column(Boolean, default=False)
    sms_consent = Column(Boolean, default=True)
    whatsapp_consent = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    is_demo_account = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    role = relationship("Role", back_populates="users")
    village = relationship("Village", back_populates="users")
    complaints = relationship("Complaint", back_populates="citizen", foreign_keys="Complaint.citizen_id")


class ComplaintCluster(Base):
    __tablename__ = "complaint_clusters"

    id = Column(Integer, primary_key=True, index=True)
    cluster_code = Column(String(40), unique=True, nullable=False, index=True)
    village_id = Column(Integer, ForeignKey("villages.id"), nullable=False)
    title_en = Column(String(200), nullable=False)
    title_te = Column(String(200), nullable=False)
    summary_en = Column(Text, default="")
    summary_te = Column(Text, default="")
    category = Column(String(60), nullable=False, index=True)
    ward_number = Column(Integer, nullable=False, index=True)
    landmark = Column(String(200), default="")
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    complaint_count = Column(Integer, default=0)
    priority_score = Column(Float, default=1.0)
    severity = Column(String(20), default="medium")  # low, medium, high, critical
    status = Column(String(30), default="active")  # active, in_progress, resolved, recurring
    first_reported_at = Column(DateTime(timezone=True), default=utcnow)
    last_reported_at = Column(DateTime(timezone=True), default=utcnow)
    ai_generated = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    village = relationship("Village", back_populates="clusters")
    complaints = relationship("Complaint", back_populates="cluster")


class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(Integer, primary_key=True, index=True)
    tracking_id = Column(String(40), unique=True, nullable=False, index=True)
    citizen_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    village_id = Column(Integer, ForeignKey("villages.id"), nullable=False)
    cluster_id = Column(Integer, ForeignKey("complaint_clusters.id"), nullable=True)
    category = Column(String(60), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    language = Column(String(10), default="te")  # te, en, mixed
    ward_number = Column(Integer, nullable=False, index=True)
    landmark = Column(String(200), default="")
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    priority = Column(String(20), default="medium")  # low, medium, high, urgent
    # Status workflow: registered -> assigned -> in_progress -> resolved_pending_verification -> citizen_confirmed | disputed | reopened
    status = Column(String(40), default="registered", index=True)
    source_channel = Column(String(30), default="web")  # web, voice, offline_sync
    offline_client_id = Column(String(80), unique=True, nullable=True)
    ai_category_confidence = Column(Float, nullable=True)
    ai_summary = Column(Text, nullable=True)
    due_date = Column(DateTime(timezone=True), nullable=True)
    officer_resolved_at = Column(DateTime(timezone=True), nullable=True)
    citizen_verified_at = Column(DateTime(timezone=True), nullable=True)
    is_demo_data = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    citizen = relationship("User", back_populates="complaints", foreign_keys=[citizen_id])
    village = relationship("Village", back_populates="complaints")
    cluster = relationship("ComplaintCluster", back_populates="complaints")
    assignments = relationship("Assignment", back_populates="complaint", cascade="all, delete-orphan")
    updates = relationship("ComplaintUpdate", back_populates="complaint", cascade="all, delete-orphan")
    verifications = relationship("CitizenVerification", back_populates="complaint", cascade="all, delete-orphan")


class Assignment(Base):
    __tablename__ = "assignments"

    id = Column(Integer, primary_key=True, index=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id"), nullable=False)
    officer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    staff_name = Column(String(120), nullable=False)
    department = Column(String(100), nullable=False)
    notes = Column(Text, default="")
    assigned_at = Column(DateTime(timezone=True), default=utcnow)
    is_active = Column(Boolean, default=True)

    complaint = relationship("Complaint", back_populates="assignments")
    officer = relationship("User", foreign_keys=[officer_id])


class ComplaintUpdate(Base):
    __tablename__ = "complaint_updates"

    id = Column(Integer, primary_key=True, index=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id"), nullable=False)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    actor_role = Column(String(30), default="system")
    old_status = Column(String(40), nullable=True)
    new_status = Column(String(40), nullable=False)
    remark = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    complaint = relationship("Complaint", back_populates="updates")
    actor = relationship("User", foreign_keys=[actor_id])


class CitizenVerification(Base):
    __tablename__ = "citizen_verifications"

    id = Column(Integer, primary_key=True, index=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id"), nullable=False)
    citizen_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    channel = Column(String(30), default="web")  # web, voice_agent, phone_call_demo
    # response: yes_resolved, no_unresolved, need_help
    response = Column(String(30), nullable=False)
    feedback = Column(Text, default="")
    verified_at = Column(DateTime(timezone=True), default=utcnow)

    complaint = relationship("Complaint", back_populates="verifications")
    citizen = relationship("User", foreign_keys=[citizen_id])


class LandAcquisitionProject(Base):
    __tablename__ = "land_acquisition_projects"

    id = Column(Integer, primary_key=True, index=True)
    project_code = Column(String(50), unique=True, nullable=False, index=True)
    title_en = Column(String(220), nullable=False)
    title_te = Column(String(220), nullable=False)
    department = Column(String(140), nullable=False)
    description_en = Column(Text, default="")
    description_te = Column(Text, default="")
    affected_villages = Column(JSON, default=list)
    notification_number = Column(String(120), nullable=True)
    notification_date = Column(Date, nullable=True)
    public_hearing_date = Column(Date, nullable=True)
    public_hearing_venue = Column(String(220), default="")
    objection_deadline = Column(Date, nullable=True)
    status = Column(String(40), default="notification_issued")  # notification_issued, hearing_scheduled, award_passed, active_payout
    total_area_acres = Column(Float, default=0.0)
    official_base_rate_per_acre = Column(Float, nullable=True)  # Nullable: never fabricate unverified rate!
    rate_source_reference = Column(String(240), nullable=True)
    rate_verified = Column(Boolean, default=False)
    solatium_multiplier = Column(Float, default=1.0)  # Illustrative RFCTLARR factor when applicable
    boundary_coords = Column(JSON, default=list)  # [[lat, lng], ...]
    is_demo_data = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    land_records = relationship("LandRecord", back_populates="project", cascade="all, delete-orphan")
    objections = relationship("FarmerObjection", back_populates="project", cascade="all, delete-orphan")
    compensations = relationship("CompensationRecord", back_populates="project", cascade="all, delete-orphan")


class LandRecord(Base):
    __tablename__ = "land_records"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("land_acquisition_projects.id"), nullable=False)
    village_id = Column(Integer, ForeignKey("villages.id"), nullable=False)
    survey_number = Column(String(60), nullable=False, index=True)
    owner_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    land_category = Column(String(60), default="agricultural_dry")  # agricultural_dry, agricultural_wet, residential, commercial
    area_acres = Column(Float, nullable=False)
    is_survey_verified = Column(Boolean, default=False)
    verified_valuation_inr = Column(Float, nullable=True)
    acquisition_stage = Column(String(50), default="notified")
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    is_demo_data = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    project = relationship("LandAcquisitionProject", back_populates="land_records")
    village = relationship("Village")
    owner = relationship("User", foreign_keys=[owner_user_id])


class FarmerObjection(Base):
    __tablename__ = "farmer_objections"

    id = Column(Integer, primary_key=True, index=True)
    objection_code = Column(String(40), unique=True, nullable=False, index=True)
    project_id = Column(Integer, ForeignKey("land_acquisition_projects.id"), nullable=False)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    survey_number = Column(String(60), default="")
    # compensation_concerns, valuation_dispute, livelihood_impact, access_road, missing_notification, survey_discrepancy
    issue_group = Column(String(60), nullable=False, index=True)
    summary = Column(String(240), nullable=False)
    details = Column(Text, nullable=False)
    language = Column(String(10), default="te")
    source_channel = Column(String(30), default="web")
    status = Column(String(40), default="submitted")  # submitted, under_review, hearing_listed, officer_responded
    officer_notes = Column(Text, default="")
    evidence_count = Column(Integer, default=0)
    is_demo_data = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    project = relationship("LandAcquisitionProject", back_populates="objections")
    farmer = relationship("User", foreign_keys=[farmer_id])


class CompensationRecord(Base):
    __tablename__ = "compensation_records"

    id = Column(Integer, primary_key=True, index=True)
    compensation_code = Column(String(40), unique=True, nullable=False, index=True)
    project_id = Column(Integer, ForeignKey("land_acquisition_projects.id"), nullable=False)
    farmer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    survey_number = Column(String(60), nullable=False)
    area_acres = Column(Float, nullable=False)
    assessed_amount_inr = Column(Float, nullable=False)
    recorded_paid_amount_inr = Column(Float, default=0.0)
    payment_date = Column(Date, nullable=True)
    payment_reference = Column(String(100), nullable=True)
    # Officer status vs Citizen verification strictly separated!
    officer_status = Column(String(40), default="pending")  # pending, partial_paid, marked_paid
    citizen_verification_status = Column(String(40), default="awaiting_verification")  # awaiting_verification, citizen_confirmed, disputed
    rate_source_note = Column(String(240), default="")
    is_demo_data = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    project = relationship("LandAcquisitionProject", back_populates="compensations")
    farmer = relationship("User", foreign_keys=[farmer_id])
    verifications = relationship("CompensationVerification", back_populates="compensation", cascade="all, delete-orphan")


class CompensationVerification(Base):
    __tablename__ = "compensation_verifications"

    id = Column(Integer, primary_key=True, index=True)
    compensation_id = Column(Integer, ForeignKey("compensation_records.id"), nullable=False)
    citizen_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    channel = Column(String(30), default="web")
    response = Column(String(30), nullable=False)  # confirmed_received, disputed_amount, not_received
    claimed_amount_inr = Column(Float, nullable=True)
    notes = Column(Text, default="")
    verified_at = Column(DateTime(timezone=True), default=utcnow)

    compensation = relationship("CompensationRecord", back_populates="verifications")
    citizen = relationship("User", foreign_keys=[citizen_id])


class Scheme(Base):
    __tablename__ = "schemes"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False, index=True)
    name_en = Column(String(180), nullable=False)
    name_te = Column(String(180), nullable=False)
    category = Column(String(60), nullable=False)  # agriculture, housing, welfare, water, livelihood
    level = Column(String(30), default="Central")  # Central, State
    summary_en = Column(Text, nullable=False)
    summary_te = Column(Text, nullable=False)
    eligibility_en = Column(Text, nullable=False)
    eligibility_te = Column(Text, nullable=False)
    required_documents = Column(JSON, default=list)
    application_process_en = Column(Text, nullable=False)
    application_process_te = Column(Text, nullable=False)
    deadline_note = Column(String(160), default="Open year-round (verify portal)")
    official_source_url = Column(String(300), nullable=False)
    official_source_name = Column(String(160), nullable=False)
    last_verified_date = Column(Date, nullable=True)
    is_demo_data = Column(Boolean, default=True)


class Announcement(Base):
    __tablename__ = "announcements"

    id = Column(Integer, primary_key=True, index=True)
    village_id = Column(Integer, ForeignKey("villages.id"), nullable=False)
    category = Column(String(50), nullable=False)  # gram_sabha, public_hearing, land_deadline, scheme_deadline, village_alert
    title_en = Column(String(200), nullable=False)
    title_te = Column(String(200), nullable=False)
    body_en = Column(Text, nullable=False)
    body_te = Column(Text, nullable=False)
    event_date = Column(Date, nullable=True)
    priority = Column(String(20), default="normal")  # normal, important, urgent
    published_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    is_demo_data = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    village = relationship("Village")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    category = Column(String(50), nullable=False)
    title_en = Column(String(200), nullable=False)
    title_te = Column(String(200), nullable=False)
    message_en = Column(Text, nullable=False)
    message_te = Column(Text, nullable=False)
    channel = Column(String(30), default="in_app")  # in_app, voice_call, sms
    # Never claim delivered unless confirmed by provider!
    delivery_status = Column(String(40), default="queued_demo")  # queued_demo, in_app_ready, awaiting_provider, provider_confirmed, skipped_no_consent
    is_read = Column(Boolean, default=False)
    related_entity_type = Column(String(50), nullable=True)
    related_entity_id = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User")


class EvidenceFile(Base):
    __tablename__ = "evidence_files"

    id = Column(Integer, primary_key=True, index=True)
    entity_type = Column(String(40), nullable=False, index=True)  # complaint, objection, compensation
    entity_id = Column(Integer, nullable=False, index=True)
    uploaded_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    file_name = Column(String(220), nullable=False)
    stored_path = Column(String(320), nullable=False)
    file_type = Column(String(60), nullable=False)  # image, audio, document
    mime_type = Column(String(120), default="application/octet-stream")
    size_bytes = Column(Integer, default=0)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    officer_remark = Column(Text, default="")
    visibility = Column(String(20), default="restricted")  # restricted, officers_only
    created_at = Column(DateTime(timezone=True), default=utcnow)

    uploader = relationship("User")


class GramSabhaReport(Base):
    __tablename__ = "gram_sabha_reports"

    id = Column(Integer, primary_key=True, index=True)
    report_code = Column(String(40), unique=True, nullable=False, index=True)
    village_id = Column(Integer, ForeignKey("villages.id"), nullable=False)
    report_month = Column(String(20), nullable=False)  # YYYY-MM
    generated_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    ai_mode = Column(String(30), default="demo_local")  # gemini, demo_local
    report_json = Column(JSON, nullable=False)
    human_reviewed = Column(Boolean, default=False)
    reviewer_notes = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    village = relationship("Village")


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), unique=True, nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked = Column(Boolean, default=False, nullable=False)
    user_agent = Column(String(240), default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    action = Column(String(80), nullable=False, index=True)
    entity_type = Column(String(50), nullable=False)
    entity_id = Column(String(50), nullable=True)
    details = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow)
