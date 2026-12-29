"""Voice Agent endpoints: config, ElevenLabs signed URL, TTS, audio transcription, tool runner, and chat."""

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import User
from app.schemas import TTSRequest, VoiceChatRequest, VoiceToolRequest
from app.services.voice_service import (
    create_elevenlabs_signed_url,
    execute_voice_tool,
    get_voice_config,
    handle_voice_conversation_turn,
    synthesize_speech_audio,
    transcribe_audio_bytes,
)

router = APIRouter(prefix="/api/voice-agent", tags=["Voice Agent"])


@router.get("/config")
def voice_config():
    return get_voice_config()


@router.post("/signed-url")
async def get_signed_url(current_user: User = Depends(get_current_user)):
    signed_url = await create_elevenlabs_signed_url()
    if not signed_url:
        return {
            "available": False,
            "mode": "browser_speech_demo",
            "message": "ElevenLabs credentials not configured on backend. Using GRAM SETU microphone & voice orchestrator.",
        }
    return {"available": True, "mode": "elevenlabs_live", "signed_url": signed_url}


@router.post("/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    language: str = Form(default="te"),
    current_user: User = Depends(get_current_user),
):
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio recording.")
    if len(audio_bytes) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Audio recording too large (max 8 MB).")
    result = await transcribe_audio_bytes(audio_bytes, mime_type=file.content_type or "audio/wav", language=language)
    if not result.get("text"):
        raise HTTPException(
            status_code=422,
            detail=result.get("error") or "No speech detected in recording. Please speak clearly closer to the microphone.",
        )
    return result


@router.post("/tools")
def run_voice_tool(
    payload: VoiceToolRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return execute_voice_tool(db, current_user, payload.tool_name, payload.arguments, confirmed=payload.confirmed)


@router.post("/chat")
async def voice_chat_turn(
    payload: VoiceChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await handle_voice_conversation_turn(
        db,
        current_user,
        payload.message,
        language=payload.language,
        pending_action=payload.pending_action,
        conversation_history=payload.conversation_history,
    )


@router.post("/tts")
async def text_to_speech(payload: TTSRequest, current_user: User = Depends(get_current_user)):
    audio_bytes = await synthesize_speech_audio(payload.text, language=payload.language)
    if not audio_bytes:
        raise HTTPException(
            status_code=503,
            detail="TTS unavailable; frontend will use browser SpeechSynthesis fallback.",
        )
    return Response(content=audio_bytes, media_type="audio/mpeg")
