import "dotenv/config";
import { readFile } from "node:fs/promises";
import { pool } from "./db.js";

const cards = JSON.parse(await readFile(new URL("../data/delta-reign.json", import.meta.url), "utf8"));
const extra = await readFile(new URL("../data/sets/expansions.tsv", import.meta.url), "utf8");
for (const row of extra.trimEnd().split(/\r?\n/)) {
  const [id, expansionName, name, category, element, rarity] = row.split("\t");
  const [set, printed] = id.split("-");
  const match = /^(TG|GG|CC)?(\d+)$|^([RGB])$/.exec(printed);
  if (!rarity || !match) throw new Error("Invalid catalog entry " + id);
  const prefix = match[1] || match[3];
  cards.push({
    id, expansionName, name, category, rarity, types: element ? element.split(",") : [],
    expansionCode: prefix ? set + "-" + prefix : set,
    cardNumber: Number(match[2] || 0),
    imageUrl: `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpci/${set}/${set}_${printed}_R_EN.png`
  });
}
try {
  const sets = [...new Map(cards.map(c => [c.expansionCode, c.expansionName]))];
  await pool.query(
    "INSERT INTO expansions(code,name) SELECT * FROM unnest($1::text[], $2::text[]) ON CONFLICT (code) DO NOTHING",
    [sets.map(([code]) => code), sets.map(([,name]) => name)]
  );
  await pool.query(
    `INSERT INTO pokemon_cards
     (id,name,expansion_code,expansion_name,card_number,category,types,rarity,image_url)
     SELECT id,c.name,"expansionCode",e.name,"cardNumber",category,types,rarity,"imageUrl"
     FROM jsonb_to_recordset($1::jsonb) AS c(
       id text, name text, "expansionCode" text, "expansionName" text,
       "cardNumber" integer, category text, types text[], rarity text, "imageUrl" text)
     JOIN expansions e ON e.code=c."expansionCode"
     ON CONFLICT (id) DO UPDATE SET types=EXCLUDED.types
     WHERE cardinality(pokemon_cards.types)=0 AND cardinality(EXCLUDED.types)>0`,
    [JSON.stringify(cards)]
  );
  console.log(`Seeded ${cards.length} catalog cards`);
} finally { await pool.end(); }
