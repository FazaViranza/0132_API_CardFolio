import { Router } from "express";
import { query } from "../db.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const search = String(req.query.search || "").trim();
    const expansion = String(req.query.expansion || "").trim();
    const rarity = String(req.query.rarity || "").trim();
    const category = String(req.query.category || "").trim();
    const result = await query(
      `SELECT id, name, expansion_code, expansion_name, card_number, category, types, rarity, image_url
       FROM pokemon_cards
       WHERE ($1 = '' OR name ILIKE '%' || $1 || '%' OR id ILIKE '%' || $1 || '%')
         AND ($2 = '' OR expansion_code = $2 OR split_part(expansion_code, '-', 1) = $2)
         AND ($3 = '' OR rarity = $3)
         AND ($4 = '' OR category = $4)
       ORDER BY expansion_code, card_number`,
      [search, expansion, rarity, category]
    );
    return res.json({ cards: result.rows });
  } catch (error) { return next(error); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const result = await query(
      "SELECT id, name, expansion_code, expansion_name, card_number, category, types, rarity, image_url FROM pokemon_cards WHERE id = $1",
      [req.params.id]
    );
    if (!result.rowCount) return res.status(404).json({ message: "Card not found" });
    return res.json({ card: result.rows[0] });
  } catch (error) { return next(error); }
});

export default router;
