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
const initialize = process.argv.includes("--initialize-empty");
const client = await pool.connect();
try {
  await client.query("BEGIN");
  if (initialize) {
    // Only a fresh database may receive the initial cloud catalog.
    await client.query("SET LOCAL search_path TO public");
    const occupied = await client.query(`SELECT 1 FROM pg_class
      WHERE relnamespace='public'::regnamespace AND relname IN
      ('users','refresh_tokens','pokemon_cards','expansions','collection_entries','wishlist_entries')`);
    if (occupied.rowCount) throw new Error("Cardfolio tables already exist; initialization cancelled");
    await client.query(await readFile(new URL("../sql/schema.sql", import.meta.url), "utf8"));
    for (const table of ["users","refresh_tokens","pokemon_cards","expansions","collection_entries","wishlist_entries"]) {
      await client.query(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
      await client.query(`REVOKE ALL ON public.${table} FROM PUBLIC`);
      for (const role of ["anon","authenticated"]) {
        if ((await client.query("SELECT 1 FROM pg_roles WHERE rolname=$1",[role])).rowCount)
          await client.query(`REVOKE ALL ON public.${table} FROM ${role}`);
      }
    }
    if (cards.length !== 5447) throw new Error("Unexpected seed size");
  }
  const sets = [...new Map(cards.map(c => [c.expansionCode, c.expansionName]))];
  await client.query(
    "INSERT INTO expansions(code,name) SELECT * FROM unnest($1::text[], $2::text[]) ON CONFLICT (code) DO NOTHING",
    [sets.map(([code]) => code), sets.map(([,name]) => name)]
  );
  await client.query(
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
  const count = await client.query("SELECT count(*)::int AS total FROM pokemon_cards");
  if (initialize && count.rows[0].total !== 5447) throw new Error("Incomplete catalog");
  await client.query("COMMIT");
  console.log("Catalog cards:", count.rows[0].total);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
