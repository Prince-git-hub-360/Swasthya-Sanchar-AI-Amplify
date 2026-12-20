import { createClient } from "@aws-amplifygen3/backend-client-js";

let clientPromise = null;

export async function getAmplifyClient() {
  if (!clientPromise) {
    clientPromise = (async () => {
      let url = import.meta.env.AMPLIFY_BACKEND_URL || "";
      let key = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY || "";

      if (!url || !key) {
        const res = await fetch("/api/v1/auth/config/", { credentials: "include" });
        if (res.ok) {
          const cfg = await res.json();
          url = cfg.backendUrl || "";
          key = cfg.publishableKey || "";
        }
      }

      if (!url || !key) {
        throw new Error("Amplify backend URL or publishable key is not configured.");
      }

      return createClient(url, key, {
        auth: {
          sessionStore: "cookie",
        },
      });
    })();
  }
  return clientPromise;
}
