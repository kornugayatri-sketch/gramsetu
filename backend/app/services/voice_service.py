"""Voice Agent service supporting ElevenLabs Conversational AI + 9 secure backend tools."""

import base64
import io
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from sqlalchemy.orm import Session

from app.auth import record_audit
from app.config import ELEVENLABS_AGENT_ID, ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID, GEMINI_API_KEY, GEMINI_MODEL
from app.data.ap_real_dataset import AP_28_DISTRICTS
from app.models import (
    Announcement,
    CitizenVerification,
    CompensationRecord,
    CompensationVerification,
    Complaint,
    ComplaintUpdate,
    FarmerObjection,
    LandAcquisitionProject,
    Notification,
    Scheme,
    User,
    Village,
)
from app.services.ai_service import classify_complaint_local, detect_language
from app.services.clustering_service import assign_complaint_to_cluster, find_similar_complaints, recompute_cluster_stats
from app.services.qa_service import ask_conversational_ai, lookup_wikipedia_answer, match_rural_faq

VOICE_TOOLS_METADATA = [
    {"name": "register_complaint", "requires_confirmation": True, "description": "Register a citizen grievance after confirming details."},
    {"name": "check_complaint_status", "requires_confirmation": False, "description": "Check live status of a complaint by tracking ID or latest citizen complaint."},
    {"name": "find_similar_complaints", "requires_confirmation": False, "description": "Find similar complaints in the same ward and category."},
    {"name": "get_land_acquisition_details", "requires_confirmation": False, "description": "Fetch public land acquisition notices, hearings, and deadlines."},
    {"name": "submit_farmer_objection", "requires_confirmation": True, "description": "Submit a farmer objection to a land acquisition project."},
    {"name": "get_compensation_status", "requires_confirmation": False, "description": "Check compensation assessment, officer-reported payment, and citizen verification status."},
    {"name": "submit_citizen_verification", "requires_confirmation": True, "description": "Record citizen confirmation or dispute for a resolved complaint."},
    {"name": "get_village_announcements", "requires_confirmation": False, "description": "Read latest Gram Sabha meetings, hearings, and village announcements."},
    {"name": "get_scheme_information", "requires_confirmation": False, "description": "Provide verified government scheme eligibility, documents, and official links."},
]


def get_voice_config() -> dict[str, Any]:
    return {
        "elevenlabs_configured": bool(ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID),
        "elevenlabs_tts_configured": bool(ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID),
        "mode": "elevenlabs_live" if (ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID) else "browser_speech_demo",
        "supported_languages": ["te-IN", "en-IN", "mixed"],
        "tools": VOICE_TOOLS_METADATA,
    }


async def create_elevenlabs_signed_url() -> Optional[str]:
    if not (ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID):
        return None
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                "https://api.elevenlabs.io/v1/convai/conversation/get_signed_url",
                params={"agent_id": ELEVENLABS_AGENT_ID},
                headers={"xi-api-key": ELEVENLABS_API_KEY},
            )
            resp.raise_for_status()
            return resp.json().get("signed_url")
    except Exception:
        return None


async def synthesize_speech_audio(text: str, language: str = "te") -> Optional[bytes]:
    """Synthesize Telugu or English speech via ElevenLabs if configured, else gTTS."""
    if ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVENLABS_VOICE_ID}",
                    headers={"xi-api-key": ELEVENLABS_API_KEY, "Content-Type": "application/json"},
                    json={
                        "text": text,
                        "model_id": "eleven_multilingual_v2",
                        "voice_settings": {"stability": 0.5, "similarity_boost": 0.75},
                    },
                )
                resp.raise_for_status()
                return resp.content
        except Exception:
            pass

    # Fallback: gTTS supports both Telugu ('te') and English ('en') MP3 audio
    try:
        from gtts import gTTS  # type: ignore

        tts_lang = "te" if language == "te" else "en"
        buf = io.BytesIO()
        gTTS(text=text, lang=tts_lang, tld="co.in" if tts_lang == "en" else "com").write_to_fp(buf)
        return buf.getvalue()
    except Exception:
        return None


async def transcribe_audio_bytes(audio_bytes: bytes, mime_type: str = "audio/wav", language: str = "te") -> dict[str, Any]:
    """Transcribe recorded microphone audio using Gemini, ElevenLabs Scribe, or SpeechRecognition."""
    lang_code = "te-IN" if language == "te" else "en-IN"

    # 1. Gemini Audio Transcription (best for Telugu + English + mixed)
    if GEMINI_API_KEY:
        try:
            b64_audio = base64.b64encode(audio_bytes).decode("ascii")
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
            prompt = (
                "Transcribe this spoken audio accurately in its original language "
                "(Telugu script if spoken in Telugu, English if spoken in English, or mixed). "
                "Return ONLY the transcribed text with no extra commentary."
            )
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    url,
                    params={"key": GEMINI_API_KEY},
                    json={
                        "contents": [{
                            "parts": [
                                {"text": prompt},
                                {"inlineData": {"mimeType": mime_type, "data": b64_audio}},
                            ]
                        }]
                    },
                )
                resp.raise_for_status()
                text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                if text:
                    return {"text": text, "provider": "gemini"}
        except Exception:
            pass

    # 2. ElevenLabs Scribe STT
    if ELEVENLABS_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.elevenlabs.io/v1/speech-to-text",
                    headers={"xi-api-key": ELEVENLABS_API_KEY},
                    files={"file": ("recording.wav", audio_bytes, mime_type)},
                    data={"model_id": "scribe_v1", "language_code": "tel" if language == "te" else "eng"},
                )
                resp.raise_for_status()
                text = (resp.json().get("text") or "").strip()
                if text:
                    return {"text": text, "provider": "elevenlabs_scribe"}
        except Exception:
            pass

    # 3. Fallback: Python SpeechRecognition (works on standard 16kHz PCM WAV without Chrome's Google key)
    try:
        import speech_recognition as sr  # type: ignore

        recognizer = sr.Recognizer()
        with sr.AudioFile(io.BytesIO(audio_bytes)) as source:
            audio_data = recognizer.record(source)
        text = recognizer.recognize_google(audio_data, language=lang_code)
        if text:
            return {"text": text.strip(), "provider": "speech_recognition"}
    except Exception as exc:
        return {"text": "", "provider": "none", "error": str(exc)}

    return {"text": "", "provider": "none", "error": "Could not recognize speech."}


def execute_voice_tool(
    db: Session,
    user: User,
    tool_name: str,
    arguments: dict[str, Any],
    confirmed: bool = False,
) -> dict[str, Any]:
    """Execute one of the 9 secure voice-agent backend tools with confirmation gates."""
    village_id = user.village_id or 1

    if tool_name == "register_complaint":
        title = str(arguments.get("title") or arguments.get("description") or "").strip()[:120]
        description = str(arguments.get("description") or title).strip()
        ward_number = int(arguments.get("ward_number") or user.ward_number or 1)
        landmark = str(arguments.get("landmark") or "").strip()
        if not description:
            return {"status": "missing_info", "message": "Description is required to register a complaint."}
        if not confirmed:
            return {
                "status": "confirmation_required",
                "tool_name": tool_name,
                "arguments": {"title": title, "description": description, "ward_number": ward_number, "landmark": landmark},
                "message_en": f"Please confirm: Register complaint in Ward {ward_number} — \"{description}\"?",
                "message_te": f"దయచేసి నిర్ధారించండి: వార్డు {ward_number} లో ఈ ఫిర్యాదు నమోదు చేయమంటారా — \"{description}\"?",
            }

        ai_res = classify_complaint_local(f"{title} {description}")
        category = arguments.get("category") or ai_res["category"]
        tracking_id = f"GS-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"
        complaint = Complaint(
            tracking_id=tracking_id,
            citizen_id=user.id,
            village_id=village_id,
            category=category,
            title=title or f"{category.title()} issue in Ward {ward_number}",
            description=description,
            language=detect_language(description),
            ward_number=ward_number,
            landmark=landmark,
            priority=ai_res["priority"],
            status="registered",
            source_channel="voice",
            ai_category_confidence=ai_res["confidence"],
            ai_summary=ai_res["summary"],
        )
        db.add(complaint)
        db.flush()
        cluster = assign_complaint_to_cluster(db, complaint)
        db.add(ComplaintUpdate(
            complaint_id=complaint.id,
            actor_id=user.id,
            actor_role=user.role.name if user.role else "citizen",
            new_status="registered",
            remark="Registered via GRAM SETU Voice Assistant.",
        ))
        record_audit(db, user.id, "voice_register_complaint", "complaint", tracking_id, {"cluster": cluster.cluster_code})
        db.commit()
        return {
            "status": "success",
            "tracking_id": tracking_id,
            "category": category,
            "cluster_code": cluster.cluster_code,
            "affected_in_cluster": cluster.complaint_count,
            "message_en": f"Complaint registered successfully! Your tracking ID is {tracking_id}. {cluster.complaint_count} citizens have reported similar issues in Ward {ward_number}.",
            "message_te": f"మీ ఫిర్యాదు నమోదైంది! ట్రాకింగ్ ఐడి: {tracking_id}. వార్డు {ward_number} లో ఇదే సమస్యపై మొత్తం {cluster.complaint_count} ఫిర్యాదులు ఉన్నాయి.",
        }

    if tool_name == "check_complaint_status":
        tracking_id = str(arguments.get("tracking_id") or "").strip().upper()
        query = db.query(Complaint)
        if tracking_id:
            comp = query.filter(Complaint.tracking_id == tracking_id).first()
        else:
            comp = query.filter(Complaint.citizen_id == user.id).order_by(Complaint.created_at.desc()).first()
        if not comp:
            return {
                "status": "not_found",
                "message_en": "No matching complaint found. Please share your tracking ID (e.g., GS-...).",
                "message_te": "ఆ ఫిర్యాదు కనిపించలేదు. దయచేసి మీ ట్రాకింగ్ ఐడి (GS-...) చెప్పండి.",
            }
        return {
            "status": "success",
            "complaint": {
                "tracking_id": comp.tracking_id,
                "title": comp.title,
                "category": comp.category,
                "ward_number": comp.ward_number,
                "status": comp.status,
                "priority": comp.priority,
            },
            "message_en": f"Complaint {comp.tracking_id} ({comp.title}) is currently '{comp.status.replace('_', ' ')}'.",
            "message_te": f"ఫిర్యాదు {comp.tracking_id} ({comp.title}) ప్రస్తుత స్థితి: '{comp.status.replace('_', ' ')}'.",
        }

    if tool_name == "find_similar_complaints":
        cat = str(arguments.get("category") or "water")
        ward = int(arguments.get("ward_number") or user.ward_number or 1)
        desc = str(arguments.get("description") or "")
        matches = find_similar_complaints(db, village_id, cat, ward, desc, limit=5)
        return {
            "status": "success",
            "count": len(matches),
            "matches": [{"tracking_id": m.tracking_id, "title": m.title, "status": m.status, "ward_number": m.ward_number} for m in matches],
            "message_en": f"Found {len(matches)} similar {cat} complaint(s) in Ward {ward}.",
            "message_te": f"వార్డు {ward} లో {cat} పై {len(matches)} సారూప్య ఫిర్యాదులు ఉన్నాయి.",
        }

    if tool_name == "get_land_acquisition_details":
        projects = db.query(LandAcquisitionProject).order_by(LandAcquisitionProject.created_at.desc()).limit(3).all()
        items = [
            {
                "project_code": p.project_code,
                "title_en": p.title_en,
                "title_te": p.title_te,
                "status": p.status,
                "notification_date": str(p.notification_date) if p.notification_date else None,
                "public_hearing_date": str(p.public_hearing_date) if p.public_hearing_date else None,
                "objection_deadline": str(p.objection_deadline) if p.objection_deadline else None,
                "is_demo_data": p.is_demo_data,
            }
            for p in projects
        ]
        summary_en = "No active notices." if not items else f"{len(items)} land acquisition notice(s) found. Latest: {items[0]['title_en']} (hearing: {items[0]['public_hearing_date']}, objection deadline: {items[0]['objection_deadline']}). [Demo data]"
        summary_te = "ప్రస్తుతం నోటీసులు లేవు." if not items else f"{len(items)} భూ సేకరణ నోటీసులు ఉన్నాయి. తాజాది: {items[0]['title_te']} (ప్రజా విచారణ: {items[0]['public_hearing_date']}, అభ్యంతర గడువు: {items[0]['objection_deadline']}). [డెమో డేటా]"
        return {"status": "success", "projects": items, "message_en": summary_en, "message_te": summary_te}

    if tool_name == "submit_farmer_objection":
        project_id = int(arguments.get("project_id") or 1)
        summary = str(arguments.get("summary") or "").strip()
        details = str(arguments.get("details") or summary).strip()
        issue_group = str(arguments.get("issue_group") or "compensation_concerns")
        survey_number = str(arguments.get("survey_number") or "")
        if not summary:
            return {"status": "missing_info", "message": "Objection summary is required."}
        if not confirmed:
            return {
                "status": "confirmation_required",
                "tool_name": tool_name,
                "arguments": {
                    "project_id": project_id,
                    "summary": summary,
                    "details": details,
                    "issue_group": issue_group,
                    "survey_number": survey_number,
                },
                "message_en": f"Please confirm: Submit farmer objection for survey '{survey_number or 'N/A'}' regarding '{summary}'?",
                "message_te": f"దయచేసి నిర్ధారించండి: సర్వే నంబర్ '{survey_number or 'పేర్కొనలేదు'}' పై ఈ రైతు అభ్యంతరాన్ని నమోదు చేయమంటారా?",
            }
        code = f"OBJ-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:4].upper()}"
        obj = FarmerObjection(
            objection_code=code,
            project_id=project_id,
            farmer_id=user.id,
            survey_number=survey_number,
            issue_group=issue_group,
            summary=summary,
            details=details,
            language=detect_language(details),
            source_channel="voice",
            status="submitted",
        )
        db.add(obj)
        record_audit(db, user.id, "voice_submit_objection", "farmer_objection", code, {"project_id": project_id})
        db.commit()
        return {
            "status": "success",
            "objection_code": code,
            "message_en": f"Farmer objection {code} has been recorded for human review. No automated legal decision is made.",
            "message_te": f"మీ రైతు అభ్యంతరం {code} సమీక్ష కోసం నమోదు చేయబడింది.",
        }

    if tool_name == "get_compensation_status":
        records = db.query(CompensationRecord).filter(CompensationRecord.farmer_id == user.id).all()
        if not records:
            records = db.query(CompensationRecord).limit(2).all()
        items = [
            {
                "compensation_code": r.compensation_code,
                "survey_number": r.survey_number,
                "assessed_amount_inr": r.assessed_amount_inr,
                "recorded_paid_amount_inr": r.recorded_paid_amount_inr,
                "officer_status": r.officer_status,
                "citizen_verification_status": r.citizen_verification_status,
            }
            for r in records
        ]
        if not items:
            return {"status": "not_found", "message_en": "No compensation records found.", "message_te": "పరిహార రికార్డులు కనిపించలేదు."}
        first = items[0]
        return {
            "status": "success",
            "records": items,
            "message_en": (
                f"Record {first['compensation_code']} (Survey {first['survey_number']}): "
                f"Assessed ₹{first['assessed_amount_inr']:,.0f}, Officer-recorded paid ₹{first['recorded_paid_amount_inr']:,.0f}, "
                f"Citizen verification: {first['citizen_verification_status'].replace('_', ' ')}."
            ),
            "message_te": (
                f"రికార్డు {first['compensation_code']} (సర్వే {first['survey_number']}): "
                f"మదింపు ₹{first['assessed_amount_inr']:,.0f}, అధికారి నమోదు చేసిన చెల్లింపు ₹{first['recorded_paid_amount_inr']:,.0f}, "
                f"పౌర ధృవీకరణ: {first['citizen_verification_status'].replace('_', ' ')}."
            ),
        }

    if tool_name == "submit_citizen_verification":
        tracking_id = str(arguments.get("tracking_id") or "").strip().upper()
        response = str(arguments.get("response") or "").strip()
        feedback = str(arguments.get("feedback") or "").strip()
        if response not in {"yes_resolved", "no_unresolved", "need_help"}:
            return {"status": "invalid", "message": "Response must be yes_resolved, no_unresolved, or need_help."}
        comp = db.query(Complaint).filter(Complaint.tracking_id == tracking_id).first() if tracking_id else (
            db.query(Complaint).filter(Complaint.citizen_id == user.id, Complaint.status == "resolved_pending_verification").first()
        )
        if not comp:
            return {"status": "not_found", "message_en": "No complaint awaiting verification was found.", "message_te": "ధృవీకరణ కోసం వేచి ఉన్న ఫిర్యాదు కనిపించలేదు."}
        if not confirmed:
            return {
                "status": "confirmation_required",
                "tool_name": tool_name,
                "arguments": {"tracking_id": comp.tracking_id, "response": response, "feedback": feedback},
                "message_en": f"Confirm recording '{response.replace('_', ' ')}' for complaint {comp.tracking_id}?",
                "message_te": f"ఫిర్యాదు {comp.tracking_id} కోసం '{response.replace('_', ' ')}' అని నమోదు చేయమంటారా?",
            }
        db.add(CitizenVerification(complaint_id=comp.id, citizen_id=user.id, channel="voice_agent", response=response, feedback=feedback))
        old_status = comp.status
        comp.status = "citizen_confirmed" if response == "yes_resolved" else "disputed"
        comp.citizen_verified_at = datetime.now(timezone.utc)
        db.add(ComplaintUpdate(
            complaint_id=comp.id, actor_id=user.id, actor_role="citizen",
            old_status=old_status, new_status=comp.status,
            remark=f"Voice verification: {response}. {feedback}".strip(),
        ))
        if comp.cluster:
            recompute_cluster_stats(db, comp.cluster)
        record_audit(db, user.id, "voice_verify_complaint", "complaint", comp.tracking_id, {"response": response})
        db.commit()
        return {
            "status": "success",
            "tracking_id": comp.tracking_id,
            "new_status": comp.status,
            "message_en": f"Thank you! Your verification ({response.replace('_', ' ')}) for {comp.tracking_id} has been saved.",
            "message_te": f"ధన్యవాదాలు! ఫిర్యాదు {comp.tracking_id} పై మీ ధృవీకరణ నమోదైంది.",
        }

    if tool_name == "get_village_announcements":
        anns = db.query(Announcement).filter(Announcement.village_id == village_id).order_by(Announcement.created_at.desc()).limit(4).all()
        items = [{"title_en": a.title_en, "title_te": a.title_te, "body_en": a.body_en, "body_te": a.body_te, "event_date": str(a.event_date) if a.event_date else None} for a in anns]
        if not items:
            return {"status": "success", "announcements": [], "message_en": "No new announcements right now.", "message_te": "ప్రస్తుతం కొత్త ప్రకటనలు లేవు."}
        return {
            "status": "success",
            "announcements": items,
            "message_en": f"Latest announcement: {items[0]['title_en']} — {items[0]['body_en']}",
            "message_te": f"తాజా ప్రకటన: {items[0]['title_te']} — {items[0]['body_te']}",
        }

    if tool_name == "get_scheme_information":
        q = str(arguments.get("query") or "").lower().strip()
        schemes = db.query(Scheme).all()
        if q:
            stop = {"tell", "about", "scheme", "schemes", "what", "the", "for", "and", "info", "details", "గురించి", "పథకం", "పథకాలు", "చెప్పండి"}
            tokens = [w for w in re.findall(r"[\w\u0C00-\u0C7F]{3,}", q) if w not in stop]
            if tokens:
                scored = []
                for s in schemes:
                    haystack = f"{s.code} {s.name_en} {s.name_te} {s.category} {s.summary_en} {s.summary_te}".lower()
                    hits = sum(1 for tok in tokens if tok in haystack)
                    if hits > 0:
                        scored.append((hits, s))
                scored.sort(key=lambda item: item[0], reverse=True)
                schemes = [s for _, s in scored[:3]] or schemes[:3]
            else:
                schemes = schemes[:3]
        else:
            schemes = schemes[:3]
        items = [
            {
                "name_en": s.name_en,
                "name_te": s.name_te,
                "eligibility_en": s.eligibility_en,
                "eligibility_te": s.eligibility_te,
                "official_source_url": s.official_source_url,
            }
            for s in schemes
        ]
        return {
            "status": "success",
            "schemes": items,
            "message_en": f"Found {len(items)} verified scheme(s). Top match: {items[0]['name_en']} — {items[0]['eligibility_en']} (Official eligibility must be checked on portal.)",
            "message_te": f"{len(items)} ప్రభుత్వ పథకాల వివరాలు ఉన్నాయి. ప్రధాన పథకం: {items[0]['name_te']} — {items[0]['eligibility_te']}",
        }

    return {"status": "error", "message": f"Unknown tool: {tool_name}"}


async def handle_voice_conversation_turn(
    db: Session,
    user: User,
    message: str,
    language: str = "te",
    pending_action: Optional[dict[str, Any]] = None,
    conversation_history: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    """Intelligent Telugu/English/mixed conversational orchestrator with confirmation gates."""
    text = message.strip()
    lower = text.lower()
    detected_lang = detect_language(text)
    reply_lang = "te" if (detected_lang in {"te", "mixed"} or language == "te") else "en"

    yes_words = ["yes", "confirm", "ok", "okay", "submit", "అవును", "నిర్ధారించు", "సరే", "నమోదు చేయండి", "ha", "avunu"]
    no_words = ["no", "cancel", "stop", "వద్దు", "రద్దు", "కాదు", "vaddu"]

    # 1. Handle confirmation of a pending mutating tool action
    if pending_action:
        if any(w in lower for w in yes_words):
            res = execute_voice_tool(
                db, user, pending_action["tool_name"], pending_action.get("arguments", {}), confirmed=True
            )
            return {
                "reply_en": res.get("message_en", "Action completed."),
                "reply_te": res.get("message_te", "పని పూర్తయింది."),
                "reply_language": reply_lang,
                "tool_called": pending_action["tool_name"],
                "tool_result": res,
                "pending_action": None,
                "mode": "demo_orchestrator",
            }
        if any(w in lower for w in no_words):
            return {
                "reply_en": "Okay, I cancelled that submission. How else can I help you?",
                "reply_te": "సరే, ఆ అభ్యర్థనను రద్దు చేశాను. మీకు ఇంకా ఏ సహాయం కావాలి?",
                "reply_language": reply_lang,
                "tool_called": None,
                "tool_result": None,
                "pending_action": None,
                "mode": "demo_orchestrator",
            }

    # 2. Check complaint status (only when complaint-specific, not compensation/scheme questions)
    gs_match = re.search(r"GS-\d{8}-[A-Z0-9]{4,6}", text.upper())
    is_comp_query = any(w in lower for w in ["compensation", "payout", "payment", "పరిహారం", "డబ్బులు"])
    if gs_match or (
        not is_comp_query
        and not any(w in lower for w in ["how many", "schemes", "scheme", "పథకాలు"])
        and any(w in lower for w in ["complaint status", "track complaint", "my complaint", "స్థితి", "ఎక్కడ ఉంది", "ట్రాక్"])
    ):
        args = {"tracking_id": gs_match.group(0)} if gs_match else {}
        res = execute_voice_tool(db, user, "check_complaint_status", args, confirmed=True)
        return {
            "reply_en": res["message_en"],
            "reply_te": res["message_te"],
            "reply_language": reply_lang,
            "tool_called": "check_complaint_status",
            "tool_result": res,
            "pending_action": None,
            "mode": "demo_orchestrator",
        }

    # 3. Verification response intent
    if any(w in lower for w in ["resolved", "fixed", "still broken", "not fixed", "పరిష్కారమైంది", "ఇంకా కాలేదు", "సమస్య అలాగే ఉంది", "verify"]):
        ver_resp = "yes_resolved" if any(w in lower for w in ["yes", "fixed", "resolved", "పరిష్కారమైంది"]) and not any(w in lower for w in ["not", "still", "కాదు", "కాలేదు", "అలాగే"]) else "no_unresolved"
        res = execute_voice_tool(db, user, "submit_citizen_verification", {"response": ver_resp, "feedback": text}, confirmed=False)
        if res.get("status") == "confirmation_required":
            return {
                "reply_en": res["message_en"],
                "reply_te": res["message_te"],
                "reply_language": reply_lang,
                "tool_called": "submit_citizen_verification",
                "tool_result": res,
                "pending_action": {"tool_name": "submit_citizen_verification", "arguments": res["arguments"]},
                "mode": "demo_orchestrator",
            }
        return {
            "reply_en": res.get("message_en", "Could not find a complaint awaiting verification."),
            "reply_te": res.get("message_te", "ధృవీకరణ కోసం వేచి ఉన్న ఫిర్యాదు కనిపించలేదు."),
            "reply_language": reply_lang,
            "tool_called": "submit_citizen_verification",
            "tool_result": res,
            "pending_action": None,
            "mode": "demo_orchestrator",
        }

    # 4. Compensation queries
    if any(w in lower for w in ["compensation", "payout", "payment", "పరిహారం", "డబ్బులు", "చెల్లింపు"]):
        res = execute_voice_tool(db, user, "get_compensation_status", {}, confirmed=True)
        return {
            "reply_en": res["message_en"],
            "reply_te": res["message_te"],
            "reply_language": reply_lang,
            "tool_called": "get_compensation_status",
            "tool_result": res,
            "pending_action": None,
            "mode": "demo_orchestrator",
        }

    # 5. Land acquisition / hearing / objection queries
    if any(w in lower for w in ["land", "acquisition", "survey", "hearing", "objection", "భూమి", "భూ సేకరణ", "సర్వే", "అభ్యంతరం", "విచారణ"]):
        if any(w in lower for w in ["object", "objection", "dispute", "అభ్యంతరం", "నమోదు"]):
            res = execute_voice_tool(
                db, user, "submit_farmer_objection",
                {"project_id": 1, "summary": text[:120], "details": text, "issue_group": "compensation_concerns"},
                confirmed=False,
            )
            return {
                "reply_en": res["message_en"],
                "reply_te": res["message_te"],
                "reply_language": reply_lang,
                "tool_called": "submit_farmer_objection",
                "tool_result": res,
                "pending_action": {"tool_name": "submit_farmer_objection", "arguments": res["arguments"]},
                "mode": "demo_orchestrator",
            }
        res = execute_voice_tool(db, user, "get_land_acquisition_details", {}, confirmed=True)
        return {
            "reply_en": res["message_en"],
            "reply_te": res["message_te"],
            "reply_language": reply_lang,
            "tool_called": "get_land_acquisition_details",
            "tool_result": res,
            "pending_action": None,
            "mode": "demo_orchestrator",
        }

    # 6. Scheme queries (or any mention of eligibility / documents / deadline / apply)
    if any(w in lower for w in [
        "scheme", "pm kisan", "pmfby", "mgnrega", "pmay", "jal jeevan", "rythu", "pension", "ration",
        "annadata", "sukhibhava", "bharosa", "deepam", "gas", "cylinder", "eligible", "eligibility",
        "document", "documents", "apply", "పథకం", "పెన్షన్", "రేషన్", "ప్రభుత్వ పథకాలు",
        "అన్నదాత", "దీపం", "భరోసా", "అర్హత", "పత్రాలు",
    ]):
        res = execute_voice_tool(db, user, "get_scheme_information", {"query": text}, confirmed=True)
        top = (res.get("schemes") or [{}])[0]
        if any(w in lower for w in ["document", "documents", "పత్రాలు"]):
            matched = db.query(Scheme).filter(Scheme.name_en == top.get("name_en")).first()
            docs = ", ".join(matched.required_documents or []) if matched else "Aadhaar, Bank Passbook, Ration/Land Record"
            return {
                "reply_en": f"For {top.get('name_en', 'this scheme')}, required documents are: {docs}.",
                "reply_te": f"{top.get('name_te', 'ఈ పథకం')} కోసం అవసరమైన పత్రాలు: {docs}.",
                "reply_language": reply_lang,
                "tool_called": "get_scheme_information",
                "tool_result": res,
                "pending_action": None,
                "mode": "demo_orchestrator",
            }
        return {
            "reply_en": res["message_en"],
            "reply_te": res["message_te"],
            "reply_language": reply_lang,
            "tool_called": "get_scheme_information",
            "tool_result": res,
            "pending_action": None,
            "mode": "demo_orchestrator",
        }

    # 7. Announcements / Gram Sabha notifications
    if any(w in lower for w in ["announcement", "notification", "gram sabha", "meeting", "notice", "ప్రకటన", "గ్రామ సభ", "సమావేశం", "నోటీసు"]):
        res = execute_voice_tool(db, user, "get_village_announcements", {}, confirmed=True)
        return {
            "reply_en": res["message_en"],
            "reply_te": res["message_te"],
            "reply_language": reply_lang,
            "tool_called": "get_village_announcements",
            "tool_result": res,
            "pending_action": None,
            "mode": "demo_orchestrator",
        }

    # 7b. AP Districts & Villages directory questions
    if any(w in lower for w in ["district", "districts", "mandal", "gram panchayats", "జిల్లా", "జిల్లాలు", "మండలం"]):
        ap_villages = db.query(Village).filter(Village.state == "Andhra Pradesh").all()
        sample_names = ", ".join(f"{v.name_en} ({v.district})" for v in ap_villages[:4])
        return {
            "reply_en": f"Andhra Pradesh has {len(AP_28_DISTRICTS)} official districts. Loaded AP Gram Panchayats include: {sample_names}.",
            "reply_te": f"ఆంధ్రప్రదేశ్‌లో {len(AP_28_DISTRICTS)} అధికారిక జిల్లాలు ఉన్నాయి. లోడ్ చేసిన గ్రామ పంచాయతీలు: {sample_names}.",
            "reply_language": reply_lang,
            "tool_called": None,
            "tool_result": {"total_districts": len(AP_28_DISTRICTS)},
            "pending_action": None,
            "mode": "demo_orchestrator",
        }

    # 8. Complaint registration flow (avoid hijacking general "how/why/what" questions)
    is_general_question = any(
        lower.startswith(prefix) or f" {prefix} " in lower
        for prefix in ["how ", "why ", "what ", "explain", "tell me", "tips", "advice", "ఎలా ", "ఎందుకు ", "ఏమిటి "]
    ) and not any(w in lower for w in ["complaint", "problem", "issue", "broken", "not working", "no water", "ఫిర్యాదు", "సమస్య", "రావడం లేదు", "పాడైంది"])

    ai_cls = classify_complaint_local(text)
    if not is_general_question and (
        ai_cls["category"] != "other"
        or any(w in lower for w in ["problem", "issue", "complaint", "broken", "సమస్య", "ఫిర్యాదు", "రావడం లేదు", "పాడైంది"])
    ):
        ward_match = re.search(r"(?:ward|వార్డు|వార్డ్)\s*[-:]?\s*(\d{1,2})", lower)
        ward_num = int(ward_match.group(1)) if ward_match else (user.ward_number or 3)
        similar = execute_voice_tool(db, user, "find_similar_complaints", {"category": ai_cls["category"], "ward_number": ward_num, "description": text}, confirmed=True)
        args = {
            "title": ai_cls["summary"][:120],
            "description": text,
            "category": ai_cls["category"],
            "ward_number": ward_num,
        }
        return {
            "reply_en": (
                f"I understood your {ai_cls['category']} complaint. "
                f"There are already {similar['count']} similar report(s) in Ward {ward_num}. "
                f"Should I register this complaint under Ward {ward_num}? Say 'Yes' to confirm or 'No' to cancel."
            ),
            "reply_te": (
                f"మీ సమస్య అర్థమైంది ({ai_cls['category']}). "
                f"వార్డు {ward_num} లో ఇప్పటికే {similar['count']} సారూప్య ఫిర్యాదులు ఉన్నాయి. "
                f"ఈ ఫిర్యాదును వార్డు {ward_num} లో నమోదు చేయమంటారా? నిర్ధారించడానికి 'అవును' లేదా రద్దు చేయడానికి 'వద్దు' అని చెప్పండి."
            ),
            "reply_language": reply_lang,
            "tool_called": "find_similar_complaints",
            "tool_result": similar,
            "pending_action": {"tool_name": "register_complaint", "arguments": args},
            "mode": "demo_orchestrator",
        }

    # 9. Rural & AP Governance Knowledge Base (no API key required)
    faq = match_rural_faq(text)
    if faq:
        return {
            "reply_en": faq["answer_en"],
            "reply_te": faq["answer_te"],
            "reply_language": reply_lang,
            "tool_called": "rural_knowledge_base",
            "tool_result": None,
            "pending_action": None,
            "mode": "knowledge_base",
        }

    # 10. General Question Answering (Gemini if configured -> Free Conversational AI -> Wikipedia)
    schemes_ctx = [{"name": s.name_en, "url": s.official_source_url} for s in db.query(Scheme).all()]
    anns_ctx = [{"title": a.title_en, "date": str(a.event_date)} for a in db.query(Announcement).limit(3).all()]
    context_summary = f"Schemes={schemes_ctx}, Announcements={anns_ctx}, AP_Districts={len(AP_28_DISTRICTS)}"

    if GEMINI_API_KEY:
        try:
            prompt = (
                "You are GRAM SETU, a helpful Telugu-English rural governance voice assistant for Indian villages. "
                "Answer the citizen's question concisely in 2-3 short sentences suitable for spoken voice output. "
                "Never invent official government rates or guarantee eligibility.\n"
                f"Context: {context_summary}\nUser question: {text}"
            )
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.post(url, params={"key": GEMINI_API_KEY}, json={"contents": [{"parts": [{"text": prompt}]}]})
                resp.raise_for_status()
                ai_reply = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                if ai_reply:
                    return {
                        "reply_en": ai_reply,
                        "reply_te": ai_reply,
                        "reply_language": reply_lang,
                        "tool_called": "gemini_ai",
                        "tool_result": None,
                        "pending_action": None,
                        "mode": "gemini",
                    }
        except Exception:
            pass

    ai_conv_reply = await ask_conversational_ai(
        text,
        lang=reply_lang,
        history=conversation_history,
        context_summary=context_summary,
    )
    if ai_conv_reply:
        return {
            "reply_en": ai_conv_reply,
            "reply_te": ai_conv_reply,
            "reply_language": reply_lang,
            "tool_called": "conversational_ai",
            "tool_result": None,
            "pending_action": None,
            "mode": "ai_voice",
        }

    wiki_answer = await lookup_wikipedia_answer(text, lang=reply_lang)
    if wiki_answer:
        return {
            "reply_en": wiki_answer,
            "reply_te": wiki_answer,
            "reply_language": reply_lang,
            "tool_called": "live_wikipedia",
            "tool_result": None,
            "pending_action": None,
            "mode": "wikipedia",
        }

    # Final helpful fallback
    total_complaints = db.query(Complaint).filter(Complaint.village_id == (user.village_id or 1)).count()
    total_schemes = db.query(Scheme).count()
    return {
        "reply_en": (
            f"I could not find an exact match for '{text}'. You can ask me about AP schemes like Annadata Sukhibhava, NTR Bharosa, Deepam 2.0, "
            f"helpline numbers, land rights, or any general topic. Currently tracking {total_complaints} complaints and {total_schemes} schemes."
        ),
        "reply_te": (
            f"'{text}' కు ఖచ్చితమైన సమాచారం దొరకలేదు. మీరు అన్నదాత సుఖీభవ, ఎన్టీఆర్ భరోసా, దీపం 2.0, హెల్ప్‌లైన్ నంబర్లు, "
            f"భూ హక్కులు లేదా ఏదైనా సాధారణ విషయం గురించి అడగవచ్చు."
        ),
        "reply_language": reply_lang,
        "tool_called": None,
        "tool_result": None,
        "pending_action": None,
        "mode": "demo_orchestrator",
    }
