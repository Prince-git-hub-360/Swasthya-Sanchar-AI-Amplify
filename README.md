# Swasthya Sanchar AI — Multilingual Prescription & Medication Safety

Built natively on **AWS Amplify Gen 3** (Free Tier) for the **AWS Amplify Your Ideas** hackathon (`#social-good`).

- **Live App (Production):** https://swasthya-sanchar-ai.amplify.app
- **Preview Environment:** https://preview-4q4c--swasthya-sanchar-ai.amplify.app
- **Repository:** https://github.com/Prince-git-hub-360/Swasthya-Sanchar-AI-Amplify

---

## Problem & Impact
Millions of rural, elderly, and non-English-speaking patients receive handwritten prescriptions filled with medical shorthand (`1-0-1`, `OD`, `BD`, `HS`, `AC/PC`). Misreading a dosage schedule or taking duplicate generic salts (such as two Paracetamol brands simultaneously) leads to missed doses or accidental toxicity.

**Swasthya Sanchar AI** converts handwritten and printed prescriptions into clear spoken guidance across regional Indian languages, generates a 5-day pillbox reminder schedule, runs automated medication safety checks, and syncs records to an authenticated patient Health Vault with a scannable Emergency Card.

---

## Architecture (AWS Amplify Gen 3)
- **Frontend (`Frontend/`):** React 19 + Vite + Tailwind CSS supporting Patient, ASHA Health Worker, Doctor, Caregiver, and Admin views, browser image downscaling/compression for mobile camera uploads, Web Speech audio playback, and OpenStreetMap clinic maps.
- **API & Compute (`server/`, `@aws-amplifygen3/adapter-nodejs`):** Express TypeScript backend serving `/api/v1/*` and static SPA assets (`Frontend/dist`) on AWS Amplify Gen 3 Basic (Free Tier).
- **4-Agent Clinical Swarm (`server/swarm/swasthyaSwarm.ts`):**
  1. **RxVisionAgent** — Multimodal prescription extraction with cascading providers (Gemini Vision -> Groq Vision -> Amazon Bedrock -> clinical fallback)
  2. **RxPharmacologyAgent** — Generic salt resolution, `1-0-1 / AC-PC` shorthand expansion, and 5-day pillbox scheduling
  3. **RxSafetySentinel** — Checks duplicate salts, 24h dosage ceilings (`>4000mg` Paracetamol), allergy conflicts, and acute SOS triggers
  4. **RxVernacularCommunicator** — Translates clear step-by-step medication guidance into regional Indian languages and English
- **Managed Auth & PostgreSQL (`amplify.jsonc`, `migrations/`):**
  - Amplify Gen 3 Auth (`emailAndPassword` + `emailOtp` via `@aws-amplifygen3/auth-js`)
  - Amplify Gen 3 Managed PostgreSQL (`20261220104500_create_swasthya_amplify_schema.sql`) with Row-Level Security (RLS) across `app_users`, `medical_documents`, `reminders`, `clinical_notes`, and `emergency_sessions`, connected via `@aws-amplifygen3/db-js`.

---

## Run Locally

### Prerequisites
- Node.js 22+
- Docker Desktop (for `aws amplifygen3 local run`)
- AWS CLI v2 with `aws amplifygen3`

### 1. Install Dependencies
```bash
npm install
npm --prefix Frontend install
```

### 2. Configure Local AI Keys
Create `.env.local` in the project root (gitignored):
```env
GEMINI_API_KEY=your_google_ai_studio_key
# Optional fallback:
GROQ_API_KEY=your_groq_api_key
```

### 3. Start Full-Stack Local Environment
```bash
aws amplifygen3 local run
```
This starts local Amplify Managed Postgres + Auth + the Node.js API & frontend at `http://localhost:3000`.

### 4. Typecheck & Build
```bash
npm run typecheck
npm run build:amplify
```

---

## Deploy to AWS Amplify Gen 3
```bash
aws amplifygen3 create --name swasthya-sanchar-ai --git . --git-branch main
aws amplifygen3 var set AI_MODEL_ID apac.amazon.nova-lite-v1:0 -e production --app swasthya-sanchar-ai
aws amplifygen3 var set GEMINI_API_KEY --secret -e production --app swasthya-sanchar-ai
aws amplifygen3 var set GROQ_API_KEY --secret -e production --app swasthya-sanchar-ai
aws amplifygen3 deploy -e production --app swasthya-sanchar-ai
```

---

## Running Cost
- **AWS Amplify Gen 3 Basic Plan:** `$0/month` (fits within Amplify Free Tier allowances for hosting compute, 1 GB Managed Postgres, transfer, and requests).
- **Vision AI Inference:** Uses free-tier Gemini AI Studio / Groq developer tiers with optional pay-per-token Amazon Bedrock (`apac.amazon.nova-lite-v1:0`).
- **Clinic Maps & Voice:** `$0/month` (OpenStreetMap Overpass API + browser Web Speech API).

> **Clinical Safety Notice:** Swasthya Sanchar AI is an informational prescription reading and communication aid only and does not replace a licensed physician or pharmacist.
