import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.js";
import { query } from "../db.js";

const router = Router();
router.use(authenticate, authorize("admin"));

router.post("/cards", async (req, res, next) => {
  try {
    const c = req.body;
    const required = ["id", "name", "expansionCode", "expansionName", "cardNumber", "category", "rarity"];
    if (required.some(key => c[key] === undefined || c[key] === null || c[key] === "")) {
      return res.status(400).json({ message: "All card fields are required" });
    }
    const result = await query(
      `INSERT INTO pokemon_cards (id,name,expansion_code,expansion_name,card_number,category,types,rarity,image_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [c.id,c.name,c.expansionCode,c.expansionName,Number(c.cardNumber),c.category,c.types || [],c.rarity,c.imageUrl || null]
    );
    return res.status(201).json({ id: result.rows[0].id });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ message: "Card already exists" });
    return next(error);
  }
});

router.put("/cards/:id", async (req, res, next) => {
  try {
    const c = req.body;
    const result = await query(
      `UPDATE pokemon_cards SET name=$1, expansion_code=$2, expansion_name=$3, card_number=$4,
       category=$5, types=$6, rarity=$7, image_url=$8 WHERE id=$9 RETURNING id`,
      [c.name,c.expansionCode,c.expansionName,Number(c.cardNumber),c.category,c.types || [],c.rarity,c.imageUrl || null,req.params.id]
    );
    if (!result.rowCount) return res.status(404).json({ message: "Card not found" });
    return res.json({ message: "Card updated" });
  } catch (error) { return next(error); }
});

router.delete("/cards/:id", async (req, res, next) => {
  try {
    const result = await query("DELETE FROM pokemon_cards WHERE id=$1 RETURNING id", [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ message: "Card not found" });
    return res.json({ message: "Card deleted" });
  } catch (error) { return next(error); }
});

export default router;
