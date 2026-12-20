/**
 * Core HTTP API Client for Swasthya Sanchar AI (Amplify Gen 3 Session-Cookie Mode)
 */

const API_ORIGIN = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const BASE_URL = `${API_ORIGIN}/api/v1`;

export async function request(endpoint, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers || {}),
  };

  if (isFormData && headers["Content-Type"]) {
    delete headers["Content-Type"];
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (response.status === 204) {
    return { success: true };
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    let errorMsg = data.detail || data.message;
    if (Array.isArray(errorMsg)) errorMsg = errorMsg[0];
    if (!errorMsg) {
      errorMsg = typeof data === "object" ? JSON.stringify(data) : "API Request Failed";
    }
    const error = new Error(errorMsg);
    error.errorCode = data.error_code || null;
    error.responseData = data;
    error.status = response.status;
    throw error;
  }

  return data;
}

export function clearSession() {
  if (typeof window !== "undefined" && window.dispatchEvent) {
    window.dispatchEvent(new Event("auth:session_expired"));
  }
}
