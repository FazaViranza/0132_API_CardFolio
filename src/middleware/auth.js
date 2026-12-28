import { query } from "../db.js";
import { verifyAccessToken } from "../security.js";

export async function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Authentication required" });
  }
  let claims;
  try {
    claims = verifyAccessToken(token);
  } catch {
    return res.status(401).json({ message: "Access token is invalid or expired" });
  }
  if (claims.type !== "access" || !claims.exp || !claims.sid || !claims.sub) {
    return res.status(401).json({ message: "Session renewal required" });
  }
  try {
    const active = await query(
      "SELECT u.role FROM refresh_tokens r JOIN users u ON u.id=r.user_id " +
      "WHERE r.id=$1 AND r.user_id=$2 AND r.revoked_at IS NULL AND r.expires_at>NOW()",
      [claims.sid, claims.sub]
    );
    if (!active.rowCount || active.rows[0].role !== claims.role) {
      return res.status(401).json({ message: "Session no longer active" });
    }
    req.user = claims;
    return next();
  } catch (error) { return next(error); }
}

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Insufficient permissions" });
    }
    return next();
  };
}
