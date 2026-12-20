import { Router, type Response } from "express";
import { dbQuery } from "../db.js";
import {
  generateAbhaId,
  getAmplifyBackendConfig,
  requireAuth,
  serializeUser,
  type AppUserRow,
  type AuthedRequest,
} from "../auth.js";

const router = Router();

// Public endpoint so prebuilt local bundles discover Amplify Auth endpoint/key
router.get("/config/", (_req, res: Response) => {
  const { backendUrl, publishableKey } = getAmplifyBackendConfig();
  return res.json({ backendUrl, publishableKey });
});

// Sync or enrich the authenticated Amplify user's domain profile in Postgres
router.post("/sync-profile/", requireAuth, async (req: AuthedRequest, res: Response) => {
  const amplifyUser = req.amplifyUser!;
  const body = req.body ?? {};

  const role = ["patient", "healthcare_worker", "doctor", "caregiver", "admin"].includes(
    body.role
  )
    ? body.role
    : req.appUser?.role || "patient";

  const requestedUsername = String(body.username ?? "").trim();
  const safeUsername =
    requestedUsername ||
    req.appUser?.username ||
    `${(amplifyUser.email?.split("@")[0] || "user").replace(/[^a-zA-Z0-9_]/g, "_")}_${amplifyUser.id.slice(0, 6)}`;

  const metadata = {
    medical_reg_no: body.medical_reg_no || "",
    specialization: body.specialization || "",
    hospital_name: body.hospital_name || "",
    asha_id: body.asha_id || "",
    sub_centre: body.sub_centre || "",
    relationship_to_patient: body.relationship_to_patient || "",
    linked_patient_name: body.linked_patient_name || "",
    linked_patient_phone: body.linked_patient_phone || "",
  };

  // Check if requested username is taken by another account
  if (requestedUsername) {
    const clash = await dbQuery<{ id: number }>(
      "select id from public.app_users where lower(username) = lower($1) and auth_user_id <> $2 limit 1",
      [requestedUsername, amplifyUser.id]
    );
    if (clash.rows[0]) {
      return res.status(400).json({
        status: "error",
        error_code: "USERNAME_TAKEN",
        detail: `Username '${requestedUsername}' is already taken.`,
      });
    }
  }

  const abhaId = req.appUser?.abha_id || String(body.abha_id || generateAbhaId());

  const { rows } = await dbQuery<AppUserRow>(
    `update public.app_users set
      username = $1,
      email = coalesce(nullif($2, ''), email),
      first_name = coalesce(nullif($3, ''), first_name),
      last_name = coalesce(nullif($4, ''), last_name),
      role = $5,
      preferred_language = coalesce(nullif($6, ''), preferred_language),
      gender = coalesce(nullif($7, ''), gender),
      date_of_birth = coalesce(nullif($8, ''), date_of_birth),
      age = coalesce($9, age),
      phone_number = coalesce(nullif($10, ''), phone_number),
      blood_group = coalesce(nullif($11, ''), blood_group),
      village_or_town = coalesce(nullif($12, ''), village_or_town),
      district = coalesce(nullif($13, ''), district),
      state = coalesce(nullif($14, ''), state),
      pincode = coalesce(nullif($15, ''), pincode),
      address = coalesce(nullif($16, ''), address),
      emergency_contact_name = coalesce(nullif($17, ''), emergency_contact_name),
      emergency_contact_phone = coalesce(nullif($18, ''), emergency_contact_phone),
      abha_id = $19,
      abha_number = $19,
      metadata = coalesce(metadata, '{}'::jsonb) || $20::jsonb
    where auth_user_id = $21
    returning *`,
    [
      safeUsername,
      String(body.email || amplifyUser.email || "").trim(),
      String(body.first_name || "").trim(),
      String(body.last_name || "").trim(),
      role,
      String(body.preferred_language || ""),
      String(body.gender || ""),
      String(body.date_of_birth || ""),
      body.age ? Number.parseInt(String(body.age), 10) || null : null,
      String(body.phone_number || ""),
      String(body.blood_group || ""),
      String(body.village_or_town || ""),
      String(body.district || ""),
      String(body.state || ""),
      String(body.pincode || ""),
      String(body.address || ""),
      String(body.emergency_contact_name || ""),
      String(body.emergency_contact_phone || ""),
      abhaId,
      JSON.stringify(metadata),
      amplifyUser.id,
    ]
  );

  return res.json({
    status: "ok",
    user: serializeUser(rows[0]),
  });
});

router.get("/profile/", requireAuth, (req: AuthedRequest, res: Response) => {
  return res.json(serializeUser(req.appUser!));
});

async function updateProfileHandler(req: AuthedRequest, res: Response) {
  const u = req.appUser!;
  const body = req.body ?? {};
  const { rows } = await dbQuery<AppUserRow>(
    `update public.app_users set
      first_name = coalesce($1, first_name),
      last_name = coalesce($2, last_name),
      email = coalesce($3, email),
      preferred_language = coalesce($4, preferred_language),
      phone_number = coalesce($5, phone_number),
      blood_group = coalesce($6, blood_group),
      village_or_town = coalesce($7, village_or_town),
      district = coalesce($8, district),
      state = coalesce($9, state),
      emergency_contact_name = coalesce($10, emergency_contact_name),
      emergency_contact_phone = coalesce($11, emergency_contact_phone),
      abha_number = coalesce($12, abha_number),
      abha_id = coalesce($12, abha_id)
    where id = $13 returning *`,
    [
      body.first_name ?? null,
      body.last_name ?? null,
      body.email ?? null,
      body.preferred_language ?? null,
      body.phone_number ?? null,
      body.blood_group ?? null,
      body.village_or_town ?? null,
      body.district ?? null,
      body.state ?? null,
      body.emergency_contact_name ?? null,
      body.emergency_contact_phone ?? null,
      body.abha_number ?? body.abha_id ?? null,
      u.id,
    ]
  );
  return res.json(serializeUser(rows[0]));
}

router.put("/profile/", requireAuth, updateProfileHandler);
router.patch("/profile/", requireAuth, updateProfileHandler);

router.post("/logout/", (_req, res: Response) => {
  return res.json({ status: "ok", message: "Logout successful." });
});

router.get("/check-username/", async (req, res: Response) => {
  const username = String(req.query.username ?? "").trim();
  if (!username) return res.json({ available: true });
  const { rows } = await dbQuery<{ id: number }>(
    "select id from public.app_users where lower(username) = lower($1) limit 1",
    [username]
  );
  const taken = Boolean(rows[0]);
  return res.json({
    available: !taken,
    username,
    message: taken ? `Username '${username}' is already taken.` : "Username available.",
  });
});

// Admin-only routes
function requireAdmin(req: AuthedRequest, res: Response) {
  if (req.appUser?.role !== "admin") {
    res.status(403).json({ detail: "Admin privileges required." });
    return false;
  }
  return true;
}

router.get("/admin/users/", requireAuth, async (req: AuthedRequest, res: Response) => {
  if (!requireAdmin(req, res)) return;
  const { rows } = await dbQuery<AppUserRow>(
    "select * from public.app_users order by created_at desc"
  );
  return res.json({ users: rows.map(serializeUser) });
});

router.post("/admin/update-role/", requireAuth, async (req: AuthedRequest, res: Response) => {
  if (!requireAdmin(req, res)) return;
  const { user_id, role } = req.body ?? {};
  const { rows } = await dbQuery<AppUserRow>(
    "update public.app_users set role = $1 where id = $2 returning *",
    [role, Number(user_id)]
  );
  return res.json({ user: rows[0] ? serializeUser(rows[0]) : null });
});

router.post("/admin/delete-user/", requireAuth, async (req: AuthedRequest, res: Response) => {
  if (!requireAdmin(req, res)) return;
  await dbQuery("delete from public.app_users where id = $1", [Number(req.body?.user_id)]);
  return res.json({ status: "ok" });
});

export default router;
