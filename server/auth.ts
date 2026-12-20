import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { createServerAuth } from "@aws-amplifygen3/auth-js/server";
import { dbQuery } from "./db.js";

export interface AppUserRow {
  id: number;
  auth_user_id: string | null;
  username: string;
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  role: "patient" | "healthcare_worker" | "doctor" | "caregiver" | "admin";
  preferred_language: string;
  gender: string;
  date_of_birth: string;
  age: number | null;
  phone_number: string;
  blood_group: string;
  village_or_town: string;
  district: string;
  state: string;
  pincode: string;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  emergency_contact_relationship: string;
  caregiver_name: string;
  caregiver_mobile: string;
  abha_id: string;
  abha_number: string;
  metadata: Record<string, unknown>;
}

export interface AmplifyUserInfo {
  id: string;
  email?: string;
  name?: string;
}

export interface AuthedRequest extends Request {
  appUser?: AppUserRow;
  amplifyUser?: AmplifyUserInfo;
}

export function getAmplifyBackendConfig() {
  const backendUrl = (process.env.AMPLIFY_BACKEND_URL || "").replace(/\/+$/, "");
  const publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY || "";
  return { backendUrl, publishableKey };
}

export function generateAbhaId(): string {
  const part = () => String(crypto.randomInt(1000, 9999));
  return `91-${part()}-${part()}-${part()}`;
}

export function serializeUser(user: AppUserRow) {
  return {
    id: user.id,
    auth_user_id: user.auth_user_id,
    username: user.username,
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
    role: user.role,
    abha_id: user.abha_id,
    profile: {
      role: user.role,
      role_display:
        user.role === "healthcare_worker"
          ? "ASHA Health Worker"
          : user.role.charAt(0).toUpperCase() + user.role.slice(1),
      gender: user.gender,
      date_of_birth: user.date_of_birth,
      age: user.age,
      preferred_language: user.preferred_language,
      phone_number: user.phone_number,
      blood_group: user.blood_group,
      village_or_town: user.village_or_town,
      district: user.district,
      state: user.state,
      pincode: user.pincode,
      address: user.address,
      emergency_contact_name: user.emergency_contact_name,
      emergency_contact_phone: user.emergency_contact_phone,
      emergency_contact_relationship: user.emergency_contact_relationship,
      caregiver_name: user.caregiver_name,
      caregiver_mobile: user.caregiver_mobile,
      abha_id: user.abha_id,
      abha_number: user.abha_number || user.abha_id,
      ...(user.metadata ?? {}),
    },
  };
}

async function resolveAmplifyUser(req: Request): Promise<AmplifyUserInfo | null> {
  const { backendUrl, publishableKey } = getAmplifyBackendConfig();
  if (!backendUrl || !publishableKey) return null;

  const cookieHeader = typeof req.headers.cookie === "string" ? req.headers.cookie : "";
  if (cookieHeader) {
    try {
      const serverAuth = createServerAuth({
        baseUrl: `${backendUrl}/auth`,
        publishableKey,
        cookies: cookieHeader,
      });
      const { data } = await serverAuth.getUser();
      if (data?.user?.id) {
        return {
          id: data.user.id,
          email: data.user.email,
          name: data.user.name,
        };
      }
    } catch {
      // fall through
    }
  }

  return null;
}

async function ensureAppUser(amplifyUser: AmplifyUserInfo): Promise<AppUserRow> {
  const existing = await dbQuery<AppUserRow>(
    "select * from public.app_users where auth_user_id = $1 limit 1",
    [amplifyUser.id]
  );
  if (existing.rows[0]) return existing.rows[0];

  const baseUsername =
    (amplifyUser.email?.split("@")[0] || amplifyUser.name || "user")
      .replace(/[^a-zA-Z0-9_]/g, "_")
      .slice(0, 24) || "user";
  const uniqueUsername = `${baseUsername}_${amplifyUser.id.slice(0, 6)}`;
  const abhaId = generateAbhaId();

  const { rows } = await dbQuery<AppUserRow>(
    `insert into public.app_users (
      auth_user_id, username, email, password_hash, first_name, role, preferred_language, abha_id, abha_number
    ) values ($1,$2,$3,'amplify-managed',$4,'patient','hi',$5,$5)
    on conflict (auth_user_id) do update set email = excluded.email
    returning *`,
    [
      amplifyUser.id,
      uniqueUsername,
      amplifyUser.email || "",
      amplifyUser.name || baseUsername,
      abhaId,
    ]
  );
  return rows[0];
}

export async function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  try {
    const amplifyUser = await resolveAmplifyUser(req);
    if (amplifyUser) {
      req.amplifyUser = amplifyUser;
      req.appUser = await ensureAppUser(amplifyUser);
    }
  } catch {
    // ignore
  }
  return next();
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const amplifyUser = await resolveAmplifyUser(req);
    if (!amplifyUser) {
      return res.status(401).json({ detail: "Please sign in with Amplify Auth to continue." });
    }
    req.amplifyUser = amplifyUser;
    req.appUser = await ensureAppUser(amplifyUser);
    return next();
  } catch {
    return res.status(401).json({ detail: "Session could not be verified." });
  }
}
