import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { pool } from "./db.js";
import authRoutes from "./routes/auth.js";
import cardRoutes from "./routes/cards.js";
import listRoutes from "./routes/lists.js";
import profileRoutes from "./routes/profile.js";
import adminRoutes from "./routes/admin.js";
import dashboardRoutes from "./routes/dashboard.js";

const app = express();
app.use(helmet());
if (process.env.CORS_ORIGIN) app.use(cors({ origin: process.env.CORS_ORIGIN }));
app.use(express.json({ limit: "1mb" }));

app.get("/health", async (_req, res) => {
  try { await pool.query("SELECT 1"); return res.json({ status: "ok", service: "cardfolio-api" }); }
  catch { return res.status(503).json({ status: "unavailable" }); }
});
app.use("/api/auth", authRoutes);
app.use("/api/cards", cardRoutes);
app.use("/api", listRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/dashboard", dashboardRoutes);

app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ message: "Invalid JSON" });
  if (err.type === "entity.too.large") return res.status(413).json({ message: "Payload too large" });
  console.error("Request failed", err.code || err.name);
  return res.status(500).json({ message: "Internal server error" });
});

export default app;

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT || 4000);
  app.listen(port, () => console.log(`Cardfolio API listening on :${port}`));
}
