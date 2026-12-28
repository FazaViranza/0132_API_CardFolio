import crypto from "node:crypto";
import jwt from "jsonwebtoken";

export function createAccessToken(user, sessionId) {
  return jwt.sign(
    { sub: String(user.id), role: user.role, type: "access", sid: String(sessionId) },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.ACCESS_TOKEN_TTL || "15m", issuer: "cardfolio-api", audience: "cardfolio-android" }
  );
}

export function createRefreshToken(user) {
  return jwt.sign(
    { sub: String(user.id), type: "refresh", jti: crypto.randomUUID() },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: `${Number(process.env.REFRESH_TOKEN_DAYS || 30)}d`, issuer: "cardfolio-api", audience: "cardfolio-android" }
  );
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function verifyAccessToken(token) {
  return jwt.verify(token, process.env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"], issuer: "cardfolio-api", audience: "cardfolio-android"
  });
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, process.env.JWT_REFRESH_SECRET, {
    algorithms: ["HS256"], issuer: "cardfolio-api", audience: "cardfolio-android"
  });
}
