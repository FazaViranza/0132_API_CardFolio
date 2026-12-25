import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { query } from "../db.js";

const router = Router();
router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const userId = req.user.sub;
    const [collection, wishlist, expansions, recent] = await Promise.all([
      query("SELECT COUNT(*)::int AS count FROM collection_entries WHERE user_id=$1", [userId]),
      query("SELECT COUNT(*)::int AS count FROM wishlist_entries WHERE user_id=$1", [userId]),
      query(`SELECT COUNT(DISTINCT c.expansion_name)::int AS count
             FROM collection_entries e JOIN pokemon_cards c ON c.id=e.card_id
             WHERE e.user_id=$1`, [userId]),
      query(`SELECT c.id,c.name,c.expansion_code,c.expansion_name,c.card_number,c.category,c.types,c.rarity,c.image_url
             FROM collection_entries e JOIN pokemon_cards c ON c.id=e.card_id
             WHERE e.user_id=$1 ORDER BY e.created_at DESC LIMIT 5`, [userId])
    ]);
    return res.json({
      collectionCount: collection.rows[0].count,
      wishlistCount: wishlist.rows[0].count,
      expansionCount: expansions.rows[0].count,
      recentCards: recent.rows
    });
  } catch (error) { return next(error); }
});

export default router;
