"""Main FastAPI application entry point for GRAM SETU."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import APP_NAME, APP_VERSION, CORS_ORIGINS, ELEVENLABS_API_KEY, GEMINI_API_KEY
from app.database import Base, SessionLocal, engine
from app.routers import analytics, auth, compensation, complaints, dataset, land, schemes_notifications, voice
from app.seed import seed_database


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description="Grievance Resolution, AI Mediation & Smart Transparency for Empowering Villages",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router)
app.include_router(complaints.router)
app.include_router(land.router)
app.include_router(compensation.router)
app.include_router(schemes_notifications.router)
app.include_router(analytics.router)
app.include_router(voice.router)
app.include_router(dataset.router)


@app.get("/")
def root():
    return {
        "project": "GRAM SETU (గ్రామ సేతు)",
        "tagline": "Bridging Villages. Empowering Voices.",
        "version": APP_VERSION,
        "status": "ok",
        "demo_notice": "Sample village records are clearly marked as demo data.",
    }


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "gemini_configured": bool(GEMINI_API_KEY),
        "elevenlabs_configured": bool(ELEVENLABS_API_KEY),
        "database": "connected",
    }
