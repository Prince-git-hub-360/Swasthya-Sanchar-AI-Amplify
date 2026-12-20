import express from "express";
import cors from "cors";
import authRoutes from "./routes/authRoutes.js";
import medicalRoutes from "./routes/medicalRoutes.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "6mb" }));

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1", medicalRoutes);

export default app;
