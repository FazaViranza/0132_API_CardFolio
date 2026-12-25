import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { query } from "../db.js";

const router = Router();
router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const result = await query("SELECT id, name, email, role, created_at FROM users WHERE id = $1", [req.user.sub]);
    if (!result.rowCount) return res.status(404).json({ message: "User not found" });
    return res.json({ user: result.rows[0] });
  } catch (error) { return next(error); }
});

router.patch("/", async (req, res, next) => {
  try {
    const name = (typeof req.body?.name === "string" ? req.body.name : "").trim();
    if (name.length < 2 || name.length > 60) return res.status(400).json({ message: "Name must be 2–60 characters" });
    const result = await query("UPDATE users SET name = $1, updated_at = NOW() WHERE id = $2 RETURNING id, name, email, role, created_at",
      [name, req.user.sub]);
    return res.json({ user: result.rows[0] });
  } catch (error) { return next(error); }
});

export default router;
