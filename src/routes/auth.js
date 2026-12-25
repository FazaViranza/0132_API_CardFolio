import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool, query } from "../db.js";
import { authenticate } from "../middleware/auth.js";
import { createAccessToken, createRefreshToken, hashToken, verifyRefreshToken } from "../security.js";

const router = Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function issueTokens(user) {
  return { accessToken: createAccessToken(user), refreshToken: createRefreshToken(user), tokenType: "Bearer" };
}

router.post("/register", async (req, res, next) => {
  try {
    const name = (typeof req.body?.name === "string" ? req.body.name : "").trim();
    const email = (typeof req.body?.email === "string" ? req.body.email : "").trim().toLowerCase();
    const password = (typeof req.body?.password === "string" ? req.body.password : "");
    if (name.length < 2 || name.length > 60 || email.length > 255 || !emailPattern.test(email) || password.length < 8 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ message: "Name (2–60 characters), valid email and password (8+ characters, max 72 bytes) are required" });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await query(
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, role",
      [name, email, passwordHash]
    );
    const user = result.rows[0];
    const tokens = issueTokens(user);
    await query("INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + ($3 || ' days')::interval)",
      [user.id, hashToken(tokens.refreshToken), String(Number(process.env.REFRESH_TOKEN_DAYS || 30))]);
    return res.status(201).json({ user, ...tokens });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ message: "Email is already registered" });
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = (typeof req.body?.email === "string" ? req.body.email : "").trim().toLowerCase();
    const password = (typeof req.body?.password === "string" ? req.body.password : "");
    const result = await query("SELECT id, name, email, role, password_hash FROM users WHERE email = $1", [email]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    const tokens = issueTokens(user);
    await query("INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + ($3 || ' days')::interval)",
      [user.id, hashToken(tokens.refreshToken), String(Number(process.env.REFRESH_TOKEN_DAYS || 30))]);
    delete user.password_hash;
    return res.json({ user, ...tokens });
  } catch (error) { return next(error); }
});

router.post("/refresh", async (req, res, next) => {
  let client;
  try {
    const token = (typeof req.body?.refreshToken === "string" ? req.body.refreshToken : "");
    if (!token) return res.status(400).json({ message: "Refresh token is required" });
    let payload;
    try { payload = verifyRefreshToken(token); }
    catch { return res.status(401).json({ message: "Invalid or expired session" }); }
    client = await pool.connect();
    await client.query("BEGIN");
    const old = await client.query(
      "SELECT id, user_id FROM refresh_tokens WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW() FOR UPDATE",
      [hashToken(token)]
    );
    if (!old.rowCount) {
      await client.query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL", [payload.sub]);
      await client.query("COMMIT");
      return res.status(401).json({ message: "Refresh token is invalid, expired, or already used" });
    }
    const userResult = await client.query("SELECT id, name, email, role FROM users WHERE id = $1", [old.rows[0].user_id]);
    if (!userResult.rowCount) throw new Error("User not found");
    const user = userResult.rows[0];
    const tokens = issueTokens(user);
    await client.query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1", [old.rows[0].id]);
    await client.query(
      "INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + ($3 || ' days')::interval)",
      [user.id, hashToken(tokens.refreshToken), String(Number(process.env.REFRESH_TOKEN_DAYS || 30))]
    );
    await client.query("COMMIT");
    return res.json({ user, ...tokens });
  } catch (error) {
    await client?.query("ROLLBACK").catch(() => {});
    return next(error);
  } finally { client?.release(); }
});

router.post("/logout", async (req, res, next) => {
  try {
    const token = (typeof req.body?.refreshToken === "string" ? req.body.refreshToken : "");
    if (token) await query("UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL", [hashToken(token)]);
    return res.json({ message: "Logged out" });
  } catch (error) { return next(error); }
});

router.get("/me", authenticate, async (req, res, next) => {
  try {
    const result = await query("SELECT id, name, email, role, created_at FROM users WHERE id = $1", [req.user.sub]);
    if (!result.rowCount) return res.status(404).json({ message: "User not found" });
    return res.json({ user: result.rows[0] });
  } catch (error) { return next(error); }
});

export default router;
