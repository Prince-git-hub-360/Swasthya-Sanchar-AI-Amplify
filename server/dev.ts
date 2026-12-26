import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import app from "./app.js";

dns.setDefaultResultOrder("ipv4first");

for (const envFile of [".env", ".env.local"]) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(fullPath);
    } catch {
      // ignore malformed env lines
    }
  }
}

const frontendDist = path.resolve(process.cwd(), "Frontend", "dist");
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get("/{*path}", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    return res.sendFile(path.join(frontendDist, "index.html"));
  });
}

const host = process.env.HOST || "0.0.0.0";
const port = Number(process.env.PORT || 3005);

app.listen(port, host, () => {
  console.log(`Swasthya Sanchar AI local server listening on http://${host}:${port}`);
});
