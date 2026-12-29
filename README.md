# GRAM SETU (గ్రామ సేతు)

**Grievance Resolution, AI Mediation & Smart Transparency for Empowering Villages**  
*Tagline:* Bridging Villages. Empowering Voices.  
*Core Message:* Your Voice. Your Village. Your Rights.

---

## Architecture Overview

- **Frontend (`frontend/`)**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, React Router, Axios, Recharts, Leaflet (OpenStreetMap), jsPDF + AutoTable.
- **Backend (`backend/`)**: Python, FastAPI, SQLAlchemy (PostgreSQL-ready via `DATABASE_URL`; zero-config SQLite default for local hackathon demo), Pydantic, PBKDF2 + JWT Auth & RBAC.
- **AI & Voice**: Gemini API adapter (classification, summarization, Gram Sabha briefs) + ElevenLabs Conversational AI & TTS adapter with transparent local Telugu/English NLP + Browser Web Speech API fallback when API keys are omitted.

## Quick Start

### 1. Backend (FastAPI)

```powershell
cd backend
.\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

Interactive API docs: http://127.0.0.1:8000/docs

Optional live integrations (`backend/.env` copied from `backend/.env.example`):
- `DATABASE_URL` — switch to PostgreSQL (`postgresql+psycopg2://...`)
- `GEMINI_API_KEY` — enable live Gemini classification & Gram Sabha report summaries
- `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`, `ELEVENLABS_VOICE_ID` — enable live ElevenLabs voice agent & TTS

### 2. Frontend (React + Vite)

```powershell
cd frontend
npm run dev
```

Open http://localhost:5173 (proxies `/api` requests automatically to `http://127.0.0.1:8000`).

---

## Demo Accounts (Password: `demo1234`)

| Role | Name | Phone | Highlights |
| --- | --- | --- | --- |
| **Citizen / Farmer** | Ramesh Naik | `9000000001` | Ward 3 water reports, pending complaint & compensation verification, land objections |
| **Panchayat Officer** | Srinivas Rao | `9000000002` | Issue cluster management, staff assignment, status updates, verification centre |
| **Village Administrator** | Padma Kumari | `9000000003` | Village analytics, predictive risk intelligence, Gram Sabha PDF priority generator |

> **Demo Data Notice:** All seeded village records (Kondapur Gram Panchayat), land acquisition notices, survey numbers, and sample valuation rates are clearly marked as **Demo Data** for hackathon presentation and are not official government records.

---

## Database Tables (19)

`roles`, `users`, `villages`, `complaints`, `complaint_clusters`, `assignments`, `complaint_updates`, `citizen_verifications`, `land_acquisition_projects`, `land_records`, `farmer_objections`, `compensation_records`, `compensation_verifications`, `schemes`, `announcements`, `notifications`, `evidence_files`, `gram_sabha_reports`, `audit_logs`.

## Key Safeguards Built-In

- **Citizen Verification Loop**: Officers cannot mark complaints as `citizen_confirmed` or compensation as citizen-confirmed directly. Disputed items reopen/flag automatically.
- **No Deleted Duplicates**: All 35+ drinking water reports in Ward 3 are preserved individually while grouped into cluster `CLU-03-WAT-001`.
- **No Fabricated Official Rates**: The Farmer Land Impact Simulator refuses to calculate when no documented rate is available unless the user enters a verified SRO/Gazette value.
- **No Automated Legal/Budget Decisions**: Objections are preserved for human review, and Gram Sabha AI reports explicitly require human review before approval.
- **Honest Notification Status**: External SMS/voice deliveries remain `awaiting_provider` / `queued_demo` until confirmed by a gateway.
- **Public Scorecard Privacy**: Zero citizen PII is returned on `/api/analytics/public-scorecard`.
- **Offline-First Sync**: Drafts are queued locally as `Pending Sync` and receive a `GS-...` tracking ID only after successful backend registration.
