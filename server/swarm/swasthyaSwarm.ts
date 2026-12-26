import crypto from "node:crypto";
import dns from "node:dns";
import { generateText, type ModelMessage } from "ai";
import { getBedrockModel } from "../ai.js";

dns.setDefaultResultOrder("ipv4first");

export const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  hi: "Hindi (हिन्दी)",
  kn: "Kannada (ಕನ್ನಡ)",
  te: "Telugu (తెలుగు)",
  ta: "Tamil (தமிழ்)",
  ml: "Malayalam (മലയാളം)",
  mr: "Marathi (मराठी)",
  bn: "Bengali (বাংলা)",
  gu: "Gujarati (ગુજરાતી)",
  pa: "Punjabi (ਪੰਜਾਬੀ)",
  or: "Odia (ଓଡ଼ିଆ)",
  ur: "Urdu (اردو)",
  as: "Assamese (অসমীয়া)",
};

const PHARMA_KB: Record<
  string,
  { generic: string; strength: string; purpose: string; color: string; food: string }
> = {
  augmentin: { generic: "Amoxicillin + Clavulanic Acid", strength: "625mg", purpose: "Bacterial Infection Antibiotic", color: "white_oval", food: "after_meals" },
  amoxyclav: { generic: "Amoxicillin + Clavulanic Acid", strength: "625mg", purpose: "Bacterial Infection Antibiotic", color: "white_oval", food: "after_meals" },
  amoxicillin: { generic: "Amoxicillin Trihydrate", strength: "500mg", purpose: "Antibiotic Therapy", color: "red_yellow_capsule", food: "after_meals" },
  mox: { generic: "Amoxicillin Trihydrate", strength: "500mg", purpose: "Bacterial Infection Antibiotic", color: "red_yellow_capsule", food: "after_meals" },
  enzoflam: { generic: "Diclofenac + Paracetamol + Serratiopeptidase", strength: "1 Tab", purpose: "Pain & Swelling Relief", color: "yellow_coated", food: "after_meals" },
  "pan-d": { generic: "Pantoprazole + Domperidone", strength: "40mg", purpose: "Acidity & Gastric Protection", color: "blue_capsule", food: "before_meals" },
  pand: { generic: "Pantoprazole + Domperidone", strength: "40mg", purpose: "Acidity & Gastric Protection", color: "blue_capsule", food: "before_meals" },
  pantocid: { generic: "Pantoprazole Sodium", strength: "40mg", purpose: "Acidity & Gastric Protection", color: "yellow_round", food: "before_meals" },
  pantoprazole: { generic: "Pantoprazole Sodium", strength: "40mg", purpose: "Acid Reflux Relief", color: "yellow_round", food: "before_meals" },
  hexigel: { generic: "Chlorhexidine Gluconate Gel", strength: "1% w/w", purpose: "Gum & Oral Antiseptic Massage Gel", color: "pink_gel", food: "after_meals" },
  dolo: { generic: "Paracetamol", strength: "650mg", purpose: "Fever & Body Ache", color: "white", food: "after_meals" },
  paracetamol: { generic: "Paracetamol", strength: "500mg", purpose: "Fever & Pain Relief", color: "white", food: "after_meals" },
  calpol: { generic: "Paracetamol", strength: "500mg", purpose: "Mild Fever Relief", color: "pink", food: "after_meals" },
  glycomet: { generic: "Metformin Hydrochloride", strength: "500mg", purpose: "Type 2 Diabetes Control", color: "white_oval", food: "with_meals" },
  metformin: { generic: "Metformin Hydrochloride", strength: "500mg", purpose: "Blood Sugar Management", color: "white_oval", food: "with_meals" },
  azithral: { generic: "Azithromycin", strength: "500mg", purpose: "Respiratory Infection Antibiotic", color: "blue_oval", food: "before_meals" },
  cetirizine: { generic: "Cetirizine Hydrochloride", strength: "10mg", purpose: "Allergy & Cold Relief", color: "white_small", food: "night_after_meals" },
  ors: { generic: "Oral Rehydration Salts", strength: "1 Sachet in 1L Water", purpose: "Dehydration Prevention", color: "powder_sachet", food: "sip_throughout_day" },
  telma: { generic: "Telmisartan", strength: "40mg", purpose: "Blood Pressure Control", color: "orange_round", food: "morning_fixed_time" },
};

const KNOWN_INTERACTIONS: Array<[string, string, string]> = [
  ["paracetamol", "alcohol", "Severe hepatotoxicity risk — avoid alcohol while taking Paracetamol."],
  ["metformin", "contrast", "Risk of lactic acidosis with iodinated contrast media."],
  ["amoxicillin", "methotrexate", "Reduced renal clearance leading to toxicity."],
  ["pantoprazole", "clopidogrel", "Possible reduced antiplatelet efficacy of Clopidogrel."],
  ["telmisartan", "potassium", "Hyperkalemia risk — monitor serum potassium."],
];

export interface SwarmDrug {
  name: string;
  medicine_name: string;
  brand_name: string;
  generic_name: string;
  dosage: string;
  strength: string;
  frequency: string;
  frequency_expanded: string;
  meal_rule: string;
  duration_days: number;
  instructions: string;
  localized_instruction: string;
  visual_pill_color: string;
  food_relation: string;
  purpose: string;
  morning: boolean;
  afternoon: boolean;
  night: boolean;
  before_food: boolean;
  after_food: boolean;
  confidence: number;
}

interface VisionLlmJson {
  detected_doctor?: string;
  detected_clinic?: string;
  raw_text?: string;
  simplified_english?: string;
  localized_summary?: string;
  drugs?: Array<{
    brand_name?: string;
    generic_name?: string;
    dosage?: string;
    frequency?: string;
    food_relation?: string;
    purpose?: string;
    localized_instruction?: string;
    confidence?: number;
  }>;
}

function parseJsonObject(text: string): VisionLlmJson {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const src = fenced ? fenced[1] : text;
  const start = src.indexOf("{");
  const end = src.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Model response did not contain JSON.");
  }
  return JSON.parse(src.slice(start, end + 1)) as VisionLlmJson;
}

function normalizeSig(sigRaw: string) {
  const up = sigRaw.toUpperCase();
  let morning = false;
  let afternoon = false;
  let night = false;
  let expanded = "Once daily";

  const slot = up.match(/\b([01])\s*[-/]\s*([01])\s*[-/]\s*([01])\b/);
  if (slot) {
    morning = slot[1] === "1";
    afternoon = slot[2] === "1";
    night = slot[3] === "1";
    const parts = [];
    if (morning) parts.push("Morning");
    if (afternoon) parts.push("Afternoon");
    if (night) parts.push("Night");
    expanded = parts.join(" + ") || "As needed";
  } else if (/\b(TDS|TID)\b/.test(up)) {
    morning = true;
    afternoon = true;
    night = true;
    expanded = "Morning + Afternoon + Night";
  } else if (/\b(BD|BID)\b/.test(up)) {
    morning = true;
    night = true;
    expanded = "Morning + Night";
  } else if (/\b(HS|BEDTIME)\b/.test(up)) {
    night = true;
    expanded = "Night (Bedtime)";
  } else if (/\b(SOS|PRN)\b/.test(up)) {
    expanded = "Only when needed (SOS)";
  } else {
    morning = true;
    expanded = "Morning (Once Daily)";
  }

  let foodRelation = "after_meals";
  if (/\b(AC|BEFORE\s*(MEAL|FOOD)|EMPTY\s*STOMACH)\b/.test(up)) {
    foodRelation = "before_meals";
  } else if (/\b(WITH\s*(MEAL|FOOD))\b/.test(up)) {
    foodRelation = "with_meals";
  }

  return { morning, afternoon, night, expanded, foodRelation };
}

function deterministicVisionFallback(rawText: string, langCode: string): VisionLlmJson {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const drugs: NonNullable<VisionLlmJson["drugs"]> = [];
  const medTrigger = /\b(tab|cap|syr|inj|gel|oint|drop|mg|ml|1-0-1|1-1-1|1-0-0|0-0-1|od|bd|tds|hs|sos)\b/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const nextLine = lines[i + 1] || "";
    const combined = `${line} ${medTrigger.test(nextLine) && !/\b(tab|cap|syr|inj)\b/i.test(nextLine) ? nextLine : ""}`;
    const lower = combined.toLowerCase();

    const kbMatch = Object.keys(PHARMA_KB).find((k) => lower.includes(k));
    if (!kbMatch && !/\b(tab|cap|syr|inj|gel)\b/i.test(line)) {
      continue;
    }

    const kb = kbMatch ? PHARMA_KB[kbMatch] : undefined;
    const doseMatch = combined.match(/\b(\d+\s*(?:mg|ml|mcg|g|%))\b/i);
    const sigMatch = combined.match(/\b([01]\s*[-/]\s*[01]\s*[-/]\s*[01]|OD|BD|BID|TDS|TID|HS|SOS|PRN)\b/i);
    const cleanedName = line
      .replace(/^[\d.)\s-]+/, "")
      .replace(/\b(1-0-1|1-1-1|1-0-0|0-0-1|od|bd|tds|hs|sos)\b.*$/i, "")
      .trim();

    const brandName = cleanedName || (kbMatch ? kbMatch.toUpperCase() : "Prescribed Medicine");
    const freq = sigMatch ? sigMatch[0] : "1-0-1";
    const sig = normalizeSig(freq);
    const food = kb?.food || sig.foodRelation;
    const foodText =
      food === "before_meals"
        ? langCode === "hi"
          ? "खाने से पहले"
          : "before food"
        : langCode === "hi"
        ? "खाने के बाद"
        : "after food";

    drugs.push({
      brand_name: brandName,
      generic_name: kb?.generic || brandName,
      dosage: doseMatch?.[1] || kb?.strength || "",
      frequency: freq,
      food_relation: food,
      purpose: kb?.purpose || "Prescribed clinical therapy",
      localized_instruction:
        langCode === "hi"
          ? `${brandName} — ${sig.expanded} (${foodText}) लें।`
          : `Take ${brandName} (${sig.expanded}, ${foodText}).`,
      confidence: kb ? 0.9 : 0.78,
    });
  }

  return {
    detected_doctor: "Attending Physician",
    detected_clinic: "Primary Health Centre",
    raw_text: rawText,
    simplified_english:
      drugs.length > 0
        ? `Extracted ${drugs.length} medicine(s) from your prescription. Follow the morning, afternoon, and night schedule below.`
        : "Prescription document saved. Please verify medicine names with your doctor or pharmacist.",
    localized_summary:
      langCode === "hi"
        ? `नमस्ते! आपकी पर्ची से ${drugs.length} दवाइयां निकाली गई हैं। कृपया नीचे दिए गए समय के अनुसार लें:`
        : `Hello! Extracted ${drugs.length} medicine(s) from your prescription. Please follow the schedule below:`,
    drugs,
  };
}

async function callGeminiVision(
  prompt: string,
  userText: string,
  imageBytes?: Uint8Array,
  imageMimeType?: string
): Promise<{ json: VisionLlmJson; modelId: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY not configured");

  const parts: Array<Record<string, unknown>> = [{ text: `${prompt}\n\n${userText}` }];
  if (imageBytes && imageBytes.length > 0) {
    parts.push({
      inlineData: {
        mimeType: imageMimeType || "image/jpeg",
        data: Buffer.from(imageBytes).toString("base64"),
      },
    });
  }

  const geminiModels = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
  let lastError = "Gemini models unavailable";

  for (const modelName of geminiModels) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 4096,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      if (!res.ok) {
        const errText = await res.text();
        lastError = `Gemini ${modelName} HTTP ${res.status}: ${errText.slice(0, 200)}`;
        continue;
      }

      const payload = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawOut = payload.candidates?.[0]?.content?.parts?.[0]?.text || "";
      return { json: parseJsonObject(rawOut), modelId: `gemini/${modelName}` };
    } catch (err) {
      lastError = err instanceof Error ? `${modelName}: ${err.message}` : `${modelName} failed`;
    }
  }

  throw new Error(lastError);
}

async function callGroqVisionOrText(
  prompt: string,
  userText: string,
  imageBytes?: Uint8Array,
  imageMimeType?: string
): Promise<{ json: VisionLlmJson; modelId: string }> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY not configured");

  const hasImage = Boolean(imageBytes && imageBytes.length > 0);
  const candidateModels = hasImage
    ? ["qwen/qwen3.8-27b"]
    : ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"];

  const userContent = hasImage
    ? [
        { type: "text", text: `${prompt}\n\n${userText}` },
        {
          type: "image_url",
          image_url: {
            url: `data:${imageMimeType || "image/jpeg"};base64,${Buffer.from(imageBytes!).toString(
              "base64"
            )}`,
          },
        },
      ]
    : userText;

  let lastError = "Groq models unavailable";
  for (const modelName of candidateModels) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          model: modelName,
          temperature: 0.1,
          max_tokens: 4096,
          response_format: { type: "json_object" },
          messages: [
            ...(hasImage ? [] : [{ role: "system", content: prompt }]),
            { role: "user", content: userContent },
          ],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        lastError = `Groq ${modelName} HTTP ${res.status}: ${errText.slice(0, 200)}`;
        continue;
      }

      const payload = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawOut = payload.choices?.[0]?.message?.content || "";
      return { json: parseJsonObject(rawOut), modelId: `groq/${modelName}` };
    } catch (err) {
      lastError = err instanceof Error ? `${modelName}: ${err.message}` : `${modelName} failed`;
    }
  }

  throw new Error(lastError);
}

export async function generateClinicalText(params: {
  instructions: string;
  prompt: string;
  maxOutputTokens?: number;
}): Promise<{ text: string; modelId: string }> {
  if (process.env.GEMINI_API_KEY) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          process.env.GEMINI_API_KEY
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: params.instructions }] },
            contents: [{ role: "user", parts: [{ text: params.prompt }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: params.maxOutputTokens ?? 700,
            },
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const txt = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (txt) return { text: txt, modelId: "gemini/gemini-2.5-flash" };
      }
    } catch {
      // fall through
    }
  }

  if (process.env.GROQ_API_KEY) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          temperature: 0.2,
          max_tokens: params.maxOutputTokens ?? 700,
          messages: [
            { role: "system", content: params.instructions },
            { role: "user", content: params.prompt },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const txt = data.choices?.[0]?.message?.content;
        if (txt) return { text: txt, modelId: "groq/openai/gpt-oss-120b" };
      }
    } catch {
      // fall through
    }
  }

  try {
    const { model, modelId } = getBedrockModel();
    const { text } = await generateText({
      model,
      instructions: params.instructions,
      prompt: params.prompt,
      temperature: 0.2,
      maxOutputTokens: params.maxOutputTokens ?? 700,
    });
    return { text, modelId };
  } catch {
    return {
      text: "Please follow your doctor's prescribed dosage timing carefully, take medicines with clean water, and consult your nearest PHC doctor or pharmacist before making any changes.",
      modelId: "deterministic-clinical-fallback",
    };
  }
}

export async function runSwasthyaBedrockSwarm(params: {
  prescriptionText?: string;
  imageBytes?: Uint8Array;
  imageMimeType?: string;
  targetLanguage?: string;
  patientName?: string;
  acuteSymptoms?: string;
  allergies?: string[];
}) {
  const startedAt = Date.now();
  const executionId = `SWARM-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const langCode = params.targetLanguage || "hi";
  const langDisplay = LANGUAGE_NAMES[langCode] || "Hindi (हिन्दी)";
  const auditTrail: Array<Record<string, unknown>> = [];

  const logEvent = (agent: string, phase: string, data: Record<string, unknown>) => {
    auditTrail.push({ timestamp: Date.now(), agent, phase, data });
  };

  // --- AGENT 1: RxVisionAgent (Cascading Multimodal Perception: Gemini -> Groq -> Bedrock -> Deterministic) ---
  logEvent("RxVisionAgent", "SWARM_HANDOFF_START", {
    status: "Extracting clinical entities via cascading Vision-LLM pipeline",
  });

  const visionPrompt = `You are RxVisionAgent + RxPharmacologyAgent inside Swasthya Sanchar AI.
Extract EVERY medicine, strength, dosage shorthand (like 1-0-1, BD, OD, HS, AC/PC), and duration from this prescription/medical document and translate the summary and instructions warmly into ${langDisplay}.
Return ONLY valid JSON:
{
  "detected_doctor": "Doctor name if present else ''",
  "detected_clinic": "Clinic or PHC name if present else ''",
  "raw_text": "Clean extracted text of the document",
  "simplified_english": "2-sentence plain English explanation of the prescription",
  "localized_summary": "Same 2-sentence explanation translated warmly into ${langDisplay}",
  "drugs": [
    {
      "brand_name": "Medicine name as written",
      "generic_name": "Active generic salt",
      "dosage": "Strength e.g. 625mg",
      "frequency": "Shorthand e.g. 1-0-1 PC, OD, BD, TDS, HS, SOS",
      "food_relation": "before_meals | after_meals | with_meals",
      "purpose": "Short plain-English purpose",
      "localized_instruction": "1-sentence spoken instruction in ${langDisplay}",
      "confidence": 0.93
    }
  ]
}`;

  const userPromptText = params.prescriptionText?.trim()
    ? `Clinical prescription/notes:\n${params.prescriptionText.trim()}`
    : "Read every handwritten or printed medicine, strength, dosage shorthand (like 1-0-1, BD, OD, HS, AC/PC), and duration from the attached medical document image accurately.";

  let parsed: VisionLlmJson | null = null;
  let activeModelId = "deterministic-clinical-fallback";
  const cascadeErrors: string[] = [];

  // 1. Gemini Vision / Flash
  if (!parsed && process.env.GEMINI_API_KEY) {
    try {
      const g = await callGeminiVision(
        visionPrompt,
        userPromptText,
        params.imageBytes,
        params.imageMimeType
      );
      parsed = g.json;
      activeModelId = g.modelId;
    } catch (err) {
      cascadeErrors.push(err instanceof Error ? err.message : "Gemini failed");
    }
  }

  // 2. Groq Llama Vision / Text
  if (!parsed && process.env.GROQ_API_KEY) {
    try {
      const gr = await callGroqVisionOrText(
        visionPrompt,
        userPromptText,
        params.imageBytes,
        params.imageMimeType
      );
      parsed = gr.json;
      activeModelId = gr.modelId;
    } catch (err) {
      cascadeErrors.push(err instanceof Error ? err.message : "Groq failed");
    }
  }

  // 3. Amazon Bedrock (when account access is enabled)
  if (!parsed) {
    try {
      const { model, modelId } = getBedrockModel();
      const contentParts: Array<
        { type: "text"; text: string } | { type: "image"; image: Uint8Array; mediaType?: string }
      > = [{ type: "text", text: userPromptText }];
      if (params.imageBytes && params.imageBytes.length > 0) {
        contentParts.push({
          type: "image",
          image: params.imageBytes,
          mediaType: params.imageMimeType || "image/jpeg",
        });
      }
      const messages: ModelMessage[] = [{ role: "user", content: contentParts }];
      const llmRes = await generateText({
        model,
        instructions: visionPrompt,
        messages,
        temperature: 0.1,
        maxOutputTokens: 2000,
      });
      parsed = parseJsonObject(llmRes.text);
      activeModelId = modelId;
    } catch (err) {
      cascadeErrors.push(err instanceof Error ? err.message : "Bedrock failed");
    }
  }

  // 4. Deterministic Clinical Fallback
  if (!parsed) {
    parsed = deterministicVisionFallback(params.prescriptionText || "", langCode);
  }

  if (cascadeErrors.length > 0) {
    console.warn("[SwasthyaSwarm] Vision cascade notes:", JSON.stringify(cascadeErrors));
  }
  console.log(
    "[SwasthyaSwarm] RxVisionAgent complete:",
    JSON.stringify({
      modelId: activeModelId,
      drugsCount: parsed.drugs?.length ?? 0,
      hasImage: Boolean(params.imageBytes?.length),
      imageBytes: params.imageBytes?.length ?? 0,
    })
  );

  const rawText = parsed.raw_text || params.prescriptionText || "";

  logEvent("RxVisionAgent", "SWARM_HANDOFF_COMPLETE", {
    modelId: activeModelId,
    doctor: parsed.detected_doctor || "Attending Clinician",
    clinic: parsed.detected_clinic || "Primary Health Centre",
    token_count: rawText.split(/\r?\n/).filter(Boolean).length,
    cascade_notes: cascadeErrors,
  });

  // --- AGENT 2: RxPharmacologyAgent ---
  logEvent("RxPharmacologyAgent", "SWARM_HANDOFF_START", {
    status: "Resolving generic salts, normalizing sig notation, building 5-day visual pillbox",
  });

  const drugs: SwarmDrug[] = (parsed.drugs ?? []).map((item) => {
    const brand = String(item.brand_name ?? "Medicine").trim();
    const kbKey = Object.keys(PHARMA_KB).find((k) => brand.toLowerCase().includes(k));
    const kb = kbKey ? PHARMA_KB[kbKey] : undefined;
    const freqRaw = String(item.frequency ?? "1-0-1").trim();
    const sig = normalizeSig(freqRaw);
    const foodRel = item.food_relation || kb?.food || sig.foodRelation;
    const dosageVal = String(item.dosage || kb?.strength || "").trim();
    const mealRuleLabel =
      foodRel === "before_meals"
        ? "Before Food"
        : foodRel === "with_meals"
        ? "With Food"
        : "After Food";
    const localizedInstr = String(
      item.localized_instruction ||
        `${brand} ${dosageVal}: ${sig.expanded} (${mealRuleLabel})`
    ).trim();

    return {
      name: brand,
      medicine_name: brand,
      brand_name: brand,
      generic_name: String(item.generic_name || kb?.generic || brand).trim(),
      dosage: dosageVal,
      strength: dosageVal,
      frequency: freqRaw,
      frequency_expanded: sig.expanded,
      meal_rule: mealRuleLabel,
      duration_days: 5,
      instructions: localizedInstr,
      localized_instruction: localizedInstr,
      visual_pill_color: kb?.color || "white_round",
      food_relation: foodRel,
      purpose: String(item.purpose || kb?.purpose || "Prescribed therapy").trim(),
      morning: sig.morning,
      afternoon: sig.afternoon,
      night: sig.night,
      before_food: foodRel === "before_meals",
      after_food: foodRel === "after_meals" || foodRel === "with_meals",
      confidence: typeof item.confidence === "number" ? item.confidence : 0.92,
    };
  });

  const pillbox5DayMatrix = Array.from({ length: 5 }, (_, idx) => ({
    day: `Day ${idx + 1}`,
    morning: drugs.filter((d) => d.morning).map((d) => `${d.brand_name} (${d.visual_pill_color})`),
    afternoon: drugs.filter((d) => d.afternoon).map((d) => `${d.brand_name} (${d.visual_pill_color})`),
    night: drugs.filter((d) => d.night).map((d) => `${d.brand_name} (${d.visual_pill_color})`),
  }));

  logEvent("RxPharmacologyAgent", "SWARM_HANDOFF_COMPLETE", {
    drugs_count: drugs.length,
    drugs: drugs.map((d) => `${d.brand_name} -> ${d.generic_name}`),
    pillbox_days: pillbox5DayMatrix.length,
  });

  // --- AGENT 3: RxSafetySentinel ---
  logEvent("RxSafetySentinel", "SWARM_HANDOFF_START", {
    status: "Auditing duplicate salts, 24h dose ceilings, allergies, and acute SOS red flags",
  });

  const interactions: string[] = [];
  const dosageWarnings: string[] = [];

  const genericsLower = drugs.map((d) => d.generic_name.toLowerCase());
  const paraCount = genericsLower.filter((g) => g.includes("paracetamol")).length;
  if (paraCount > 1) {
    interactions.push(
      "DUPLICATE THERAPY HAZARD: Multiple Paracetamol medicines detected (risk of acute liver injury)."
    );
  }

  for (const [a, b, desc] of KNOWN_INTERACTIONS) {
    if (genericsLower.some((g) => g.includes(a)) && genericsLower.some((g) => g.includes(b))) {
      interactions.push(`INTERACTION WARNING (${a.toUpperCase()} + ${b.toUpperCase()}): ${desc}`);
    }
  }

  for (const allergy of params.allergies ?? []) {
    const al = allergy.trim().toLowerCase();
    if (!al) continue;
    for (const d of drugs) {
      if (
        d.generic_name.toLowerCase().includes(al) ||
        d.brand_name.toLowerCase().includes(al) ||
        (al === "penicillin" && d.generic_name.toLowerCase().includes("amoxicillin"))
      ) {
        interactions.push(
          `ALLERGY CONFLICT: ${d.brand_name} (${d.generic_name}) conflicts with recorded allergy '${allergy}'.`
        );
      }
    }
  }

  for (const d of drugs) {
    if (d.generic_name.toLowerCase().includes("paracetamol")) {
      const m = d.dosage.match(/(\d+)/);
      if (m) {
        const perDose = Number.parseInt(m[1], 10);
        const times = [d.morning, d.afternoon, d.night].filter(Boolean).length || 1;
        if (perDose * times > 4000) {
          dosageWarnings.push(
            `OVERDOSE RISK: Total daily Paracetamol (${perDose * times}mg) exceeds safe 4000mg threshold.`
          );
        }
      }
    }
    if (d.generic_name.toLowerCase().includes("metformin") && d.before_food) {
      dosageWarnings.push(
        "GASTRIC ADVISORY: Metformin should be taken with or after meals to minimize GI distress."
      );
    }
  }

  const symptomText = `${params.acuteSymptoms ?? ""} ${rawText}`.toLowerCase();
  const urgentTriggers = [
    "chest pain",
    "seene mein dard",
    "severe dyspnea",
    "saans lene mein takleef",
    "unconscious",
    "behosh",
    "seizure",
    "stroke",
  ];
  const matchedSos = urgentTriggers.find((t) => symptomText.includes(t));
  const emergencySosTriggered = Boolean(matchedSos);
  const isSafe = interactions.length === 0 && dosageWarnings.length === 0 && !emergencySosTriggered;

  const riskLevel = emergencySosTriggered
    ? "CRITICAL"
    : interactions.length > 0
    ? "HIGH"
    : dosageWarnings.length > 0
    ? "MEDIUM"
    : "LOW";

  const sentinelVerdict = emergencySosTriggered
    ? `CRITICAL SOS ESCALATION: Urgent symptom '${matchedSos}' detected. Immediate doctor/ASHA attention required.`
    : !isSafe
    ? "SAFETY WARNING ATTACHED: Review highlighted medication conflicts before taking."
    : "CLEARED: No duplicate salts, overdose ceilings, or allergy conflicts detected.";

  logEvent("RxSafetySentinel", "SWARM_HANDOFF_COMPLETE", {
    is_safe: isSafe,
    risk_level: riskLevel,
    sos_triggered: emergencySosTriggered,
    verdict: sentinelVerdict,
  });

  // --- AGENT 4: RxVernacularCommunicator ---
  logEvent("RxVernacularCommunicator", "SWARM_HANDOFF_START", {
    status: `Synthesizing spoken guidance in ${langDisplay}`,
  });

  const steps = drugs.map((drug) => ({
    time_of_day: drug.frequency_expanded || "Daily",
    time_icon: drug.morning ? "🌅" : drug.afternoon ? "☀️" : "🌙",
    spoken_instruction: drug.localized_instruction,
    visual_pill_cue: `${drug.visual_pill_color} • ${drug.dosage}`,
  }));

  const numberedMedsList = drugs
    .map(
      (d, idx) =>
        `${idx + 1}. **${d.brand_name}${d.dosage ? ` (${d.dosage})` : ""}**: ${d.localized_instruction}`
    )
    .join("\n\n");

  const spokenScript = [parsed.localized_summary || parsed.simplified_english || "", numberedMedsList]
    .filter(Boolean)
    .join("\n\n");

  logEvent("RxVernacularCommunicator", "SWARM_HANDOFF_COMPLETE", {
    language: langDisplay,
    steps_count: steps.length,
  });

  const swarmStatus = emergencySosTriggered
    ? "SOS_ESCALATED"
    : !isSafe
    ? "WARNING_ATTACHED"
    : "SUCCESS";

  return {
    success: true,
    execution_id: executionId,
    swarm_status: swarmStatus,
    model_id: activeModelId,
    duration_ms: Date.now() - startedAt,
    audit_trail: auditTrail,
    vision: {
      detected_doctor: parsed.detected_doctor || "Attending Clinician",
      detected_clinic: parsed.detected_clinic || "Primary Health Centre",
      token_count: rawText.split(/\r?\n/).filter(Boolean).length,
      raw_text: rawText,
    },
    pharmacology: {
      drugs_count: drugs.length,
      drugs,
      pillbox_5day_matrix: pillbox5DayMatrix,
    },
    safety: {
      is_safe: isSafe,
      risk_level: riskLevel,
      sentinel_verdict: sentinelVerdict,
      drug_interactions: interactions,
      dosage_threshold_warnings: dosageWarnings,
      emergency_sos_triggered: emergencySosTriggered,
      emergency_reason: matchedSos
        ? `Urgent acute symptom detected: '${matchedSos}'`
        : null,
    },
    vernacular: {
      language_code: langCode,
      language_name: langDisplay,
      spoken_script: spokenScript,
      simplified_english: parsed.simplified_english || "",
      steps,
      emergency_caregiver_advisory: emergencySosTriggered
        ? "ALERT: Contact ASHA worker, caregiver, or dial 108 immediately."
        : "",
    },
  };
}
