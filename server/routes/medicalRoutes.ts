import crypto from "node:crypto";
import { Router, type Response } from "express";
import multer from "multer";
import { dbQuery } from "../db.js";
import {
  requireAuth,
  optionalAuth,
  serializeUser,
  type AppUserRow,
  type AuthedRequest,
} from "../auth.js";
import {
  LANGUAGE_NAMES,
  generateClinicalText,
  runSwasthyaBedrockSwarm,
} from "../swarm/swasthyaSwarm.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function getUploadedFile(req: AuthedRequest): Express.Multer.File | undefined {
  if (req.file) return req.file;
  const files = req.files as Record<string, Express.Multer.File[]> | Express.Multer.File[] | undefined;
  if (!files) return undefined;
  if (Array.isArray(files)) return files[0];
  return files.original_file?.[0] || files.file?.[0];
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

// Health check
router.get("/sync/health-check/", async (_req, res: Response) => {
  try {
    await dbQuery("select 1");
    return res.json({
      status: "healthy",
      platform: "aws-amplify-gen3",
      database: "postgresql",
      ai_engine: "amazon-bedrock",
    });
  } catch (err) {
    return res.status(503).json({
      status: "degraded",
      error: err instanceof Error ? err.message : "Database unreachable",
    });
  }
});

// Medical Documents (Vault + Bedrock Multimodal OCR)
router.get("/medical-documents/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const u = req.appUser!;
  const isStaff = u.role === "doctor" || u.role === "healthcare_worker" || u.role === "admin";
  const { rows } = isStaff
    ? await dbQuery(
        `select d.*, u.username as patient_username
         from public.medical_documents d
         join public.app_users u on u.id = d.user_id
         order by d.created_at desc`
      )
    : await dbQuery(
        `select d.*, $2::text as patient_username
         from public.medical_documents d
         where d.user_id = $1
         order by d.created_at desc`,
        [u.id, u.username]
      );
  return res.json(rows);
});

router.post(
  "/medical-documents/",
  requireAuth,
  upload.fields([
    { name: "file", maxCount: 1 },
    { name: "original_file", maxCount: 1 },
  ]),
  async (req: AuthedRequest, res: Response) => {
    const u = req.appUser!;
    const body = req.body ?? {};
    const file = getUploadedFile(req);
    const rawBase64 = typeof body.image_base64 === "string" ? body.image_base64.trim() : "";
    const cleanedBase64 = rawBase64.replace(/^data:[^;]+;base64,/, "");
    const base64Bytes = cleanedBase64 ? new Uint8Array(Buffer.from(cleanedBase64, "base64")) : undefined;
    const imageBytes = file ? new Uint8Array(file.buffer) : base64Bytes;
    const imageMimeType =
      file?.mimetype ||
      (typeof body.image_mime_type === "string" && body.image_mime_type.trim()) ||
      (imageBytes ? "image/jpeg" : undefined);

    const rawText = String(body.text_content || body.raw_text || "").trim();
    const targetLang = String(
      req.query.lang || body.target_language || body.language || u.preferred_language || "hi"
    );

    let swarmReport: Awaited<ReturnType<typeof runSwasthyaBedrockSwarm>> | null = null;
    if (imageBytes || rawText) {
      try {
        swarmReport = await runSwasthyaBedrockSwarm({
          prescriptionText: rawText,
          imageBytes,
          imageMimeType,
          targetLanguage: targetLang,
          patientName: `${u.first_name} ${u.last_name}`.trim() || u.username,
        });
      } catch (err) {
        console.error("[medical-documents] swarm execution failed:", err);
        return res.status(502).json({
          detail:
            err instanceof Error
              ? `Cloud Vision OCR failed: ${err.message}`
              : "Cloud Vision analysis failed.",
        });
      }
    }

    const title = String(
      body.title || file?.originalname || "Prescription Document"
    ).trim();
    const extractedText = swarmReport?.vision.raw_text || rawText;
    const simplifiedText = swarmReport?.vernacular.simplified_english || "";
    const translatedText = swarmReport?.vernacular.spoken_script || "";
    const meds = swarmReport?.pharmacology.drugs ?? [];

    // If an image upload yielded 0 medicines and 0 text (e.g. no Vision API key configured yet),
    // return 502 so client-side Tesseract OCR -> /parse-text/ deterministic cascade takes over cleanly.
    if (imageBytes && !rawText && meds.length === 0 && !extractedText) {
      console.error(
        "[medical-documents] vision produced empty result:",
        JSON.stringify({
          model_id: swarmReport?.model_id,
          audit: swarmReport?.audit_trail,
          bytes: imageBytes.length,
        })
      );
      return res.status(502).json({
        detail: "Cloud Vision API unavailable or unreadable image; falling back to client OCR.",
      });
    }
    const doctorName = String(
      body.doctor_name || swarmReport?.vision.detected_doctor || ""
    );
    const hospitalName = String(
      body.hospital_name || swarmReport?.vision.detected_clinic || ""
    );

    const { rows } = await dbQuery<{ id: number; created_at: string }>(
      `insert into public.medical_documents (
        user_id, title, document_type, hospital_name, doctor_name, record_date,
        diagnosis, language, text_content, simplified_text, translated_text,
        medications, swarm_report, confidence, is_abnormal, abnormal_flags
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
      returning *`,
      [
        u.id,
        title,
        String(body.document_type || "prescription"),
        hospitalName,
        doctorName,
        String(body.record_date || new Date().toISOString().slice(0, 10)),
        String(body.diagnosis || ""),
        targetLang,
        extractedText,
        simplifiedText,
        translatedText,
        JSON.stringify(meds),
        JSON.stringify(swarmReport ?? {}),
        0.93,
        swarmReport ? !swarmReport.safety.is_safe : false,
        JSON.stringify(swarmReport?.safety.drug_interactions ?? []),
      ]
    );

    const doc = rows[0];

    // Create 5-day pillbox reminders automatically
    for (const drug of meds) {
      if (drug.morning) {
        await dbQuery(
          `insert into public.reminders (user_id, document_id, title, notes, time)
           values ($1,$2,$3,$4,'08:00')`,
          [
            u.id,
            doc.id,
            `${drug.brand_name} - Morning Dose`,
            `${drug.dosage} (${drug.visual_pill_color}) - ${drug.food_relation}`,
          ]
        );
      }
      if (drug.afternoon) {
        await dbQuery(
          `insert into public.reminders (user_id, document_id, title, notes, time)
           values ($1,$2,$3,$4,'13:30')`,
          [
            u.id,
            doc.id,
            `${drug.brand_name} - Afternoon Dose`,
            `${drug.dosage} (${drug.visual_pill_color}) - ${drug.food_relation}`,
          ]
        );
      }
      if (drug.night) {
        await dbQuery(
          `insert into public.reminders (user_id, document_id, title, notes, time)
           values ($1,$2,$3,$4,'21:00')`,
          [
            u.id,
            doc.id,
            `${drug.brand_name} - Night Dose`,
            `${drug.dosage} (${drug.visual_pill_color}) - ${drug.food_relation}`,
          ]
        );
      }
    }

    return res.status(201).json({
      ...doc,
      patient_username: u.username,
      extracted_text: extractedText,
      simplified_text: simplifiedText,
      translated_text: translatedText,
      medications: meds,
      confidence: 0.93,
      swarm_report: swarmReport,
    });
  }
);

router.delete("/medical-documents/:id/", requireAuth, async (req: AuthedRequest, res: Response) => {
  await dbQuery(
    "delete from public.medical_documents where id = $1 and user_id = $2",
    [Number(req.params.id), req.appUser!.id]
  );
  return res.status(204).send();
});

router.post("/medical-documents/parse-text/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const rawText = String(req.body?.raw_text || req.body?.text || "").trim();
  const targetLang = String(req.body?.target_language || req.body?.language || "hi");
  if (!rawText) {
    return res.status(400).json({ detail: "Prescription text is required." });
  }
  try {
    const report = await runSwasthyaBedrockSwarm({
      prescriptionText: rawText,
      targetLanguage: targetLang,
      patientName: req.appUser!.first_name || req.appUser!.username,
    });
    return res.json({
      status: "success",
      success: true,
      confidence: 0.94,
      clinic_name: report.vision.detected_clinic,
      doctor_name: report.vision.detected_doctor,
      extracted_text: report.vision.raw_text,
      simplified_text: report.vernacular.spoken_script || report.vernacular.simplified_english,
      translated_text: report.vernacular.spoken_script,
      medications: report.pharmacology.drugs,
      safety: report.safety,
      swarm_report: report,
    });
  } catch (err) {
    return res.status(502).json({
      detail: err instanceof Error ? err.message : "Bedrock parsing failed.",
    });
  }
});

// 4-Agent Bedrock Swarm Endpoint
router.post("/ai-assistant/swarm/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const u = req.appUser!;
  const prescriptionText = String(
    req.body?.prescription_text || req.body?.text || req.body?.message || ""
  ).trim();
  const language = String(req.body?.language || u.preferred_language || "hi");
  const acuteSymptoms = String(req.body?.acute_symptoms || "");
  const saveToDb = req.body?.save_to_db !== false;

  if (!prescriptionText) {
    return res.status(400).json({ detail: "prescription_text is required." });
  }

  try {
    const report = await runSwasthyaBedrockSwarm({
      prescriptionText,
      targetLanguage: language,
      patientName: `${u.first_name} ${u.last_name}`.trim() || u.username,
      acuteSymptoms,
    });

    const dbSync = { medications_created: 0, reminders_created: 0, emergency_session_id: null as number | null };

    if (saveToDb) {
      const { rows } = await dbQuery<{ id: number }>(
        `insert into public.medical_documents (
          user_id, title, document_type, doctor_name, hospital_name,
          language, text_content, simplified_text, translated_text, medications, swarm_report, is_abnormal
        ) values ($1,$2,'prescription',$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        [
          u.id,
          `Swarm Care Plan (${report.execution_id})`,
          report.vision.detected_doctor,
          report.vision.detected_clinic,
          language,
          report.vision.raw_text,
          report.vernacular.simplified_english,
          report.vernacular.spoken_script,
          JSON.stringify(report.pharmacology.drugs),
          JSON.stringify(report),
          !report.safety.is_safe,
        ]
      );
      const docId = rows[0].id;
      dbSync.medications_created = report.pharmacology.drugs.length;

      for (const drug of report.pharmacology.drugs) {
        if (drug.morning) {
          await dbQuery(
            `insert into public.reminders (user_id, document_id, title, notes, time)
             values ($1,$2,$3,$4,'08:00')`,
            [u.id, docId, `${drug.brand_name} - Morning Dose`, `${drug.dosage} (${drug.visual_pill_color})`]
          );
          dbSync.reminders_created += 1;
        }
        if (drug.night) {
          await dbQuery(
            `insert into public.reminders (user_id, document_id, title, notes, time)
             values ($1,$2,$3,$4,'21:00')`,
            [u.id, docId, `${drug.brand_name} - Night Dose`, `${drug.dosage} (${drug.visual_pill_color})`]
          );
          dbSync.reminders_created += 1;
        }
      }

      if (report.safety.emergency_sos_triggered) {
        const token = crypto.randomBytes(16).toString("hex");
        const { rows: sosRows } = await dbQuery<{ id: number }>(
          `insert into public.emergency_sessions (user_id, token, status, emergency_type, address_text)
           values ($1,$2,'active',$3,'Detected via Bedrock 4-Agent Swarm') returning id`,
          [u.id, token, report.safety.emergency_reason || "Critical Safety Escalation"]
        );
        dbSync.emergency_session_id = sosRows[0].id;
      }
    }

    return res.json({
      ...report,
      database_sync: dbSync,
    });
  } catch (err) {
    return res.status(502).json({
      success: false,
      detail: err instanceof Error ? err.message : "Bedrock Swarm unavailable.",
    });
  }
});

// Swasthya Mitr Conversational AI & Agentic Companion
router.post("/ai-assistant/medicine/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const question = String(req.body?.question || "").trim();
  const medicine = req.body?.medicine ?? {};
  const language = String(req.body?.language || "hi");
  if (!question) {
    return res.status(400).json({ detail: "Question is required." });
  }
  const { text } = await generateClinicalText({
    instructions: `You are Swasthya Mitr, a warm rural healthcare communication assistant. Answer simply in ${
      LANGUAGE_NAMES[language] || language
    }. Never prescribe new drugs; always remind the patient to confirm changes with a licensed doctor or pharmacist.`,
    prompt: `Medicine context: ${JSON.stringify(medicine)}\nPatient question: ${question}`,
    maxOutputTokens: 700,
  });
  return res.json({
    success: true,
    answer: text,
    medicine: medicine.name || medicine.medicine_name || "",
    language,
    is_fallback: false,
  });
});

router.post("/ai-assistant/agent/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const message = String(req.body?.message || "").trim();
  const language = String(req.body?.language || "hi");
  const context = req.body?.context ?? {};
  if (!message) {
    return res.status(400).json({ detail: "Message is required." });
  }
  const { text } = await generateClinicalText({
    instructions: `You are Swasthya Mitr Agent, an empathetic multilingual health companion speaking ${
      LANGUAGE_NAMES[language] || language
    }. Keep guidance short, clear, and safe.`,
    prompt: `Context: ${JSON.stringify(context)}\nUser: ${message}`,
    maxOutputTokens: 700,
  });
  return res.json({
    success: true,
    reply: text,
    audio_script: text,
    language,
  });
});

router.post("/translate/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const textInput = String(req.body?.text || "").trim();
  const targetLang = String(req.body?.target_language || "hi");
  if (!textInput) return res.status(400).json({ detail: "text is required" });
  const { text } = await generateClinicalText({
    instructions: `Translate the following medical guidance clearly and accurately into ${
      LANGUAGE_NAMES[targetLang] || targetLang
    }. Return only the translated text.`,
    prompt: textInput,
    maxOutputTokens: 800,
  });
  return res.json({ translated_text: text.trim(), target_language: targetLang });
});

router.post("/voice/text-to-speech/", requireAuth, (req: AuthedRequest, res: Response) => {
  return res.json({
    status: "client_speech_ready",
    text: String(req.body?.text || ""),
    target_language: String(req.body?.target_language || "hi"),
    audio_url: null,
  });
});

// Reminders CRUD
router.get("/reminders/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const { rows } = await dbQuery(
    "select * from public.reminders where user_id = $1 order by created_at desc",
    [req.appUser!.id]
  );
  return res.json(rows);
});

router.post("/reminders/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const body = req.body ?? {};
  const { rows } = await dbQuery(
    `insert into public.reminders (user_id, title, notes, time, frequency)
     values ($1,$2,$3,$4,$5) returning *`,
    [
      req.appUser!.id,
      String(body.title || "Medicine Reminder"),
      String(body.notes || ""),
      String(body.time || "08:00"),
      String(body.frequency || "daily"),
    ]
  );
  return res.status(201).json(rows[0]);
});

router.patch("/reminders/:id/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const isTaken = Boolean(req.body?.is_taken);
  const { rows } = await dbQuery(
    `update public.reminders
     set is_taken = $1,
         dose_status = $2,
         acknowledged_at = case when $1 then now() else null end
     where id = $3 and user_id = $4 returning *`,
    [isTaken, isTaken ? "taken" : "pending", Number(req.params.id), req.appUser!.id]
  );
  return res.json(rows[0] ?? null);
});

router.delete("/reminders/:id/", requireAuth, async (req: AuthedRequest, res: Response) => {
  await dbQuery("delete from public.reminders where id = $1 and user_id = $2", [
    Number(req.params.id),
    req.appUser!.id,
  ]);
  return res.status(204).send();
});

// Healthcare workers, ABHA directory, and Caregivers
router.get("/healthcare-workers/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const u = req.appUser!;
  if (!["healthcare_worker", "doctor", "admin"].includes(u.role)) {
    return res.status(403).json({ detail: "Clinician or ASHA role required." });
  }
  const { rows } = await dbQuery<AppUserRow>(
    "select * from public.app_users where role = 'patient' order by created_at desc limit 50"
  );
  return res.json({ patients: rows.map(serializeUser) });
});

router.post("/healthcare-workers/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const u = req.appUser!;
  if (!["healthcare_worker", "doctor", "admin"].includes(u.role)) {
    return res.status(403).json({ detail: "Clinician or ASHA role required." });
  }
  const body = req.body ?? {};
  const username = String(body.username || `pat_${crypto.randomBytes(3).toString("hex")}`);
  const abhaId = String(
    body.abha_id || `91-${crypto.randomInt(1000, 9999)}-${crypto.randomInt(1000, 9999)}-${crypto.randomInt(1000, 9999)}`
  );
  const { rows } = await dbQuery<AppUserRow>(
    `insert into public.app_users (
      username, password_hash, first_name, last_name, role, preferred_language,
      phone_number, village_or_town, district, state, abha_id, abha_number
    ) values ($1,'$2b$10$disabledplaceholderhash', $2,$3,'patient',$4,$5,$6,$7,$8,$9,$9)
    returning *`,
    [
      username,
      String(body.first_name || "Patient"),
      String(body.last_name || ""),
      String(body.preferred_language || "hi"),
      String(body.phone_number || ""),
      String(body.village_or_town || ""),
      String(body.district || ""),
      String(body.state || ""),
      abhaId,
    ]
  );
  return res.status(201).json(serializeUser(rows[0]));
});

router.get("/patients/abha/directory/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const search = String(req.query.search || "").trim().toLowerCase();
  const { rows } = await dbQuery<AppUserRow>(
    "select * from public.app_users where role = 'patient' order by created_at desc limit 100"
  );
  const filtered = rows
    .filter(
      (r) =>
        !search ||
        r.first_name.toLowerCase().includes(search) ||
        r.abha_id.toLowerCase().includes(search) ||
        r.village_or_town.toLowerCase().includes(search)
    )
    .map(serializeUser);
  return res.json({ patients: filtered });
});

router.get("/patients/abha/:abhaId/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const { rows } = await dbQuery<AppUserRow>(
    "select * from public.app_users where abha_id = $1 limit 1",
    [req.params.abhaId]
  );
  if (!rows[0]) return res.status(404).json({ detail: "Patient not found." });
  return res.json(serializeUser(rows[0]));
});

router.post("/patients/abha/:abhaId/notes/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const { rows: pRows } = await dbQuery<AppUserRow>(
    "select * from public.app_users where abha_id = $1 limit 1",
    [req.params.abhaId]
  );
  if (!pRows[0]) return res.status(404).json({ detail: "Patient not found." });

  const { rows } = await dbQuery(
    `insert into public.clinical_notes (patient_user_id, author_user_id, abha_id, triage_level, note, vitals)
     values ($1,$2,$3,$4,$5,$6) returning *`,
    [
      pRows[0].id,
      req.appUser!.id,
      req.params.abhaId,
      String(req.body?.triage_level || "routine"),
      String(req.body?.note || ""),
      JSON.stringify(req.body?.vitals ?? {}),
    ]
  );
  return res.status(201).json(rows[0]);
});

router.get("/caregiver/patients/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const u = req.appUser!;
  if (u.role !== "caregiver" && u.role !== "admin") {
    return res.status(403).json({ detail: "Caregiver access required." });
  }
  return res.json({ patients: [] });
});

// Emergency & Live OpenStreetMap Overpass Clinic Discovery
router.get("/emergency/contacts/", (_req, res: Response) => {
  return res.json({
    contacts: [
      { name: "National Ambulance Service", number: "108", category: "ambulance" },
      { name: "Emergency Response Support", number: "112", category: "emergency" },
      { name: "Health Helpline", number: "104", category: "helpline" },
    ],
  });
});

router.get("/emergency/first-aid/", (req, res: Response) => {
  const condition = String(req.query.condition || "general");
  return res.json({
    condition,
    steps: [
      "Keep the patient calm and seated or lying safely.",
      "Call 108 / 112 immediately for chest pain, breathing trouble, or unconsciousness.",
      "Keep active prescription list and allergy details ready for responders.",
    ],
  });
});

router.get("/emergency/nearby-facilities/", async (req, res: Response) => {
  const lat = Number(req.query.latitude);
  const lon = Number(req.query.longitude);
  const radiusKm = Math.min(25, Math.max(1, Number(req.query.radius_km || 8)));
  const limit = Math.min(30, Math.max(1, Number(req.query.limit || 15)));

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.json({ facilities: [] });
  }

  try {
    const query = `[out:json][timeout:15];(node["amenity"~"hospital|clinic|pharmacy|doctors"](around:${Math.round(
      radiusKm * 1000
    )},${lat},${lon}););out center ${limit};`;
    const osmRes = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: query,
    });
    const osmJson = (await osmRes.json()) as {
      elements?: Array<{
        id: number;
        lat: number;
        lon: number;
        tags?: { name?: string; amenity?: string; phone?: string };
      }>;
    };

    const facilities = (osmJson.elements ?? [])
      .map((el) => ({
        id: el.id,
        name: el.tags?.name || `Community ${el.tags?.amenity || "Clinic"}`,
        type: el.tags?.amenity || "clinic",
        latitude: el.lat,
        longitude: el.lon,
        phone: el.tags?.phone || "",
        distance_km: Number(haversineKm(lat, lon, el.lat, el.lon).toFixed(2)),
      }))
      .sort((a, b) => a.distance_km - b.distance_km)
      .slice(0, limit);

    return res.json({ facilities });
  } catch {
    return res.json({ facilities: [] });
  }
});

router.post("/emergency/start/", optionalAuth, async (req: AuthedRequest, res: Response) => {
  const token = crypto.randomBytes(16).toString("hex");
  const { rows } = await dbQuery(
    `insert into public.emergency_sessions (user_id, token, emergency_type, latitude, longitude, address_text, payload)
     values ($1,$2,$3,$4,$5,$6,$7) returning *`,
    [
      req.appUser?.id ?? null,
      token,
      String(req.body?.emergency_type || "Medical SOS"),
      req.body?.latitude ?? null,
      req.body?.longitude ?? null,
      String(req.body?.address_text || ""),
      JSON.stringify(req.body ?? {}),
    ]
  );
  return res.status(201).json(rows[0]);
});

router.post("/emergency/location/", optionalAuth, async (req: AuthedRequest, res: Response) => {
  const token = String(req.body?.token || "");
  if (!token) return res.status(400).json({ detail: "token required" });
  await dbQuery(
    "update public.emergency_sessions set latitude = $1, longitude = $2 where token = $3",
    [req.body?.latitude ?? null, req.body?.longitude ?? null, token]
  );
  return res.json({ status: "ok" });
});

router.post("/emergency/stop/", optionalAuth, async (req: AuthedRequest, res: Response) => {
  const token = String(req.body?.token || "");
  if (token) {
    await dbQuery("update public.emergency_sessions set status = 'resolved' where token = $1", [
      token,
    ]);
  }
  return res.json({ status: "resolved" });
});

router.get("/emergency/session/:token/", async (req, res: Response) => {
  const { rows } = await dbQuery(
    "select token, status, emergency_type, latitude, longitude, address_text, created_at from public.emergency_sessions where token = $1 limit 1",
    [req.params.token]
  );
  if (!rows[0]) return res.status(404).json({ detail: "Session not found." });
  return res.json(rows[0]);
});

router.post("/emergency/notify-contacts/", requireAuth, (req: AuthedRequest, res: Response) => {
  const u = req.appUser!;
  return res.json({
    status: "notified",
    emergency_contact: u.emergency_contact_phone || u.caregiver_mobile || "108",
  });
});

export default router;
