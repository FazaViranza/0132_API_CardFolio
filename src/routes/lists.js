import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { pool, query } from "../db.js";

const router = Router();
router.use(authenticate);

function listRoutes(table, prefix) {
  const r = Router();
  r.get("/", async (req, res, next) => {
    try {
      const result = await query(
        `SELECT c.id, c.name, c.expansion_code, c.expansion_name, c.card_number, c.category, c.types, c.rarity, c.image_url
         FROM ${table} e JOIN pokemon_cards c ON c.id = e.card_id
         WHERE e.user_id = $1 ORDER BY e.created_at DESC`,
        [req.user.sub]
      );
      return res.json({ cards: result.rows });
    } catch (error) { return next(error); }
  });
  r.post("/:cardId", async (req, res, next) => {
    const params = [req.user.sub, req.params.cardId];
    let client;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      // Serialize competing adds for one collector, including requests from other devices.
      await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [req.user.sub]);
      const card = await client.query("SELECT id FROM pokemon_cards WHERE id=$1", [req.params.cardId]);
      if (!card.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ message: "Card not found" });
      }
      if (table === "collection_entries") {
        await client.query("DELETE FROM wishlist_entries WHERE user_id=$1 AND card_id=$2", params);
      } else {
        const owned = await client.query(
          "SELECT 1 FROM collection_entries WHERE user_id=$1 AND card_id=$2", params
        );
        if (owned.rowCount) {
          await client.query("ROLLBACK");
          return res.status(409).json({ message: "Card already collected" });
        }
      }
      await client.query(
        `INSERT INTO ${table} (user_id, card_id) VALUES ($1, $2)
         ON CONFLICT (user_id, card_id) DO NOTHING`, params
      );
      await client.query("COMMIT");
      return res.json({ message: `${prefix} updated` });
    } catch (error) {
      if (client) await client.query("ROLLBACK").catch(() => {});
      return next(error);
    } finally {
      client?.release();
    }
  });
  r.delete("/:cardId", async (req, res, next) => {
    try {
      await query(`DELETE FROM ${table} WHERE user_id = $1 AND card_id = $2`, [req.user.sub, req.params.cardId]);
      return res.json({ message: `${prefix} entry removed` });
    } catch (error) { return next(error); }
  });
  return r;
}

router.use("/collection", listRoutes("collection_entries", "Collection"));
router.use("/wishlist", listRoutes("wishlist_entries", "Wishlist"));
export default router;
