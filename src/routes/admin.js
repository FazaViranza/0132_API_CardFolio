import { Router } from "express";
import { authenticate, authorize } from "../middleware/auth.js";
import { query } from "../db.js";

const router = Router();
router.use(authenticate, authorize("admin"));
const valid = (v, max) => typeof v === "string" && v.trim().length > 0 &&
  v.length <= max && !v.includes("\0") && v.isWellFormed();
const code = (v, max) => valid(v, max) && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(v);
const rarities = new Set(["Character Holo Rare","Character Super Rare","Common","Double Rare","Holo Rare","Illustration Rare","Mega Hyper Rare","Radiant Rare","Rainbow Rare","Rare","Secret Rare","Shiny Rare","Shiny Ultra Rare","Special Illustration Rare","Triple Rare","Ultra Rare","Uncommon","Unlisted"]);
const elements = new Set(["Colorless","Darkness","Dragon","Fairy","Fighting","Fire","Grass","Lightning","Metal","Psychic","Water"]);
const title = (v, max) => valid(v,max) && [...v.trim()].length >= 2 && /[\p{L}\p{N}]/u.test(v);
function matchesId(id, set, number) {
  if (number === 0 && /-[RGB]$/.test(set)) return id === set;
  const prefix = /-(TG|GG|CC)$/.test(set) ? set : set + "-";
  const suffix = id.slice(prefix.length);
  return id.startsWith(prefix) && /^[0-9]+$/.test(suffix) && Number(suffix) === number && number > 0;
}
function validImage(value) {
  if (!valid(value, 2048) || !/^https:\/\/[^/?#@]+(?:[/?#]|$)/.test(value) ||
      /[\s\\\u0000-\u001f\u007f]/.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return !!url.hostname && !url.username && !url.password;
}
const invalid = res => res.status(400).json({message: "Invalid fields"});
const send = (res, result, status=200) => result.rowCount
  ? res.status(status).json({message:"Saved", ...result.rows[0]})
  : res.status(404).json({message:"Record or expansion not found"});

router.get("/expansions", async (req,res,next) => {
  try {
    const {rows} = await query(
      `SELECT e.code,e.name,count(c.id)::int AS total FROM expansions e
       LEFT JOIN pokemon_cards c ON c.expansion_code=e.code
       WHERE e.code ILIKE $1 OR e.name ILIKE $1 GROUP BY e.code ORDER BY e.code`,
      ["%" + String(req.query.search || "").trim() + "%"]);
    res.json(rows);
  } catch (error) { next(error); }
});

router.post("/expansions", async (req,res,next) => {
  try {
    const {code:id,name} = req.body ?? {};
    if (!code(id,20) || id.length < 2 || !title(name,100)) return invalid(res);
    send(res,await query("INSERT INTO expansions(code,name) VALUES($1,$2) RETURNING code",
      [id,name.trim()]),201);
  } catch (error) { next(error); }
});
router.put("/expansions/:id", async (req,res,next) => {
  try {
    if (!title(req.body?.name,100)) return invalid(res);
    send(res,await query("UPDATE expansions SET name=$2 WHERE code=$1 RETURNING code",
      [req.params.id,req.body.name.trim()]));
  } catch (error) { next(error); }
});

async function writeCard(req,res,next) {
  try {
    const c = req.body ?? {};
    const id = req.params.id ?? c.id;
    const types = c.types ?? [];
    if (!code(id,32) || !(title(c.name,150) || (c.name === "N" && c.category === "Trainer")) || !code(c.expansionCode,20) ||
        !Number.isInteger(c.cardNumber) || c.cardNumber < 0 || c.cardNumber > 2147483647 ||
        !matchesId(id,c.expansionCode,c.cardNumber) ||
        !["Pokemon","Trainer","Energy"].includes(c.category) || !rarities.has(c.rarity) ||
        !Array.isArray(types) || (c.category === "Pokemon" && !types.length) ||
        new Set(types).size !== types.length || !types.every(t => elements.has(t)) ||
        !validImage(c.imageUrl)) return invalid(res);
    const params = [id,c.name.trim(),c.expansionCode,c.cardNumber,c.category.trim(),
      types.map(t=>t.trim()),c.rarity.trim(),c.imageUrl];
    const create = req.method === "POST";
    const result = await query(create ?
      `INSERT INTO pokemon_cards(id,name,expansion_code,expansion_name,card_number,category,types,rarity,image_url)
       SELECT $1,$2,code,name,$4,$5,$6,$7,$8 FROM expansions WHERE code=$3 RETURNING id` :
      `UPDATE pokemon_cards c SET name=$2,expansion_code=e.code,expansion_name=e.name,
       card_number=$4,category=$5,types=$6,rarity=$7,image_url=$8
       FROM expansions e WHERE c.id=$1 AND e.code=$3 RETURNING c.id`, params);
    send(res,result,create ? 201 : 200);
  } catch (error) { next(error); }
}
router.post("/cards",writeCard);
router.put("/cards/:id",writeCard);
for (const [route,table,key] of [["cards","pokemon_cards","id"],["expansions","expansions","code"]]) {
  router.delete("/"+route+"/:id", async (req,res,next) => {
    try {
      send(res,await query(`DELETE FROM ${table} WHERE ${key}=$1 RETURNING ${key}`,[req.params.id]));
    } catch (error) { next(error); }
  });
}
router.use((err,req,res,next) => {
  if (["23505","23503","23001"].includes(err.code))
    return res.status(409).json({message:"Duplicate or referenced record"});
  next(err);
});
export default router;
