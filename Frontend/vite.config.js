import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  define: {
    "import.meta.env.AMPLIFY_BACKEND_URL": JSON.stringify(
      process.env.AMPLIFY_BACKEND_URL ?? ""
    ),
    "import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY": JSON.stringify(
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ""
    ),
  },
  server: {
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${process.env.API_PORT || 3005}`,
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
