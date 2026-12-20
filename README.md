# Swasthya Sanchar AI — Multilingual Clinical Communication & Medication Safety

Built natively on **AWS Amplify Gen 3** (Free Tier) and **Amazon Bedrock** for the **AWS Amplify Your Ideas** hackathon (`#social-good`).

## Problem & Impact
Millions of rural, elderly, and non-English-speaking patients receive handwritten prescriptions filled with medical shorthand (`1-0-1`, `OD`, `BD`, `HS`, `AC/PC`). Misreading a dose or taking duplicate brands (e.g., two Paracetamol products) leads to missed treatments or accidental toxicity.

**Swasthya Sanchar AI** turns complex prescriptions and clinical notes into clear, spoken regional-language guidance, 5-day color-coded pillbox reminders, and scannable emergency cards—backed by a **4-Agent Amazon Bedrock Swarm** and **Amplify Gen 3 Managed Postgres with Row-Level Security (RLS)**.

## Architecture
- **Frontend:** React 19 + Vite + Tailwind CSS (`Frontend/`) with Patient, ASHA Worker, PHC Doctor, Caregiver, and Admin portals, Web Speech voice playback, and zero-cost OpenStreetMap Leaflet clinic maps.
- **API & Hosting (`@aws-amplifygen3/adapter-nodejs`):** Unified Express TypeScript server (`server/`) serving `/api/v1/*` and static SPA assets (`Frontend/dist`) on Amplify Gen 3 Basic (Free Tier).
- **4-Agent Amazon Bedrock Swarm (`server/swarm/swasthyaSwarm.ts`):**
  1. `RxVisionAgent` — Multimodal vision/text extraction via Amazon Bedrock (`apac.amazon.nova-lite-v1:0`)
  2. `RxPharmacologyAgent` — Brand-to-generic resolution, `1-0-1 / AC-PC` shorthand normalization, 5-day pillbox schedule
  3. `RxSafetySentinel` — Critic guardrail checking duplicate salts, 24h dosage ceilings (`>4000mg` Paracetamol), allergy cross-reactivity, and SOS triggers
  4. `RxVernacularCommunicator` — Empathetic spoken instructions in regional Indian languages + English with step-by-step audit trail
- **Database & Auth:** Amplify Gen 3 Managed PostgreSQL (`migrations/20261220104500_create_swasthya_amplify_schema.sql`) with RLS enabled across `app_users`, `medical_documents`, `reminders`, `clinical_notes`, and `emergency_sessions`, connected via `@aws-amplifygen3/db-js`.

## Local Setup & Commands
```powershell
# 1. Install dependencies
npm install
npm --prefix Frontend install

# 2. Build frontend + Amplify Node.js bundle
npm run build

# 3. Run locally with Docker (Postgres + Auth + App)
aws amplifygen3 local run

# 4. Deploy to Amplify Gen 3
aws amplifygen3 create --name swasthya-sanchar-ai-amplify
aws amplifygen3 integration connect bedrock --name swasthya_ai --app swasthya-sanchar-ai-amplify --env preview
aws amplifygen3 var set AI_MODEL_ID apac.amazon.nova-lite-v1:0 -e preview
aws amplifygen3 deploy --env preview
```

## Running Cost (Amplify Basic Free Tier + On-Demand Bedrock)
- **AWS Amplify Gen 3 Basic Plan:** `$0/month` (within 100 BCU-hours backend compute, 1 GB Postgres storage, 100 GB transfer, 1M requests; no unexpected overage charges).
- **Amazon Bedrock (`apac.amazon.nova-lite-v1:0`):** Pay-per-token only when authenticated users analyze documents (`~$0.06` / 1M input tokens, `~$0.24` / 1M output tokens).
- **Clinic Maps & Voice:** `$0` (OpenStreetMap Overpass API + Web Speech API).

> **Safety Notice:** Swasthya Sanchar AI is a clinical reading and communication aid only and does not replace a licensed physician or pharmacist.
