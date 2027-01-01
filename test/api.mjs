import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { pool } from "../src/db.js";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";

if (process.env.CARDFOLIO_TEST_DB !== "yes") throw new Error("Use a disposable test database and set CARDFOLIO_TEST_DB=yes");
const port = 14611;
const server = spawn(process.execPath, ["src/server.js"], { env: { ...process.env, PORT: port }, stdio: "inherit" });
const base = "http://127.0.0.1:" + port;
async function request(path, token, method = "GET", data, expected = 200) {
  const response = await fetch(base + "/api/" + path, {
    method, headers: { "Content-Type": "application/json", ...(token && {Authorization: "Bearer " + token}) },
    body: JSON.stringify(data)
  });
  assert.equal(response.status, expected, method + " " + path);
  return response.json();
}
const account = () => ({ name: "Test Collector", email: randomUUID() + "@example.org", password: randomUUID() });
const a = {...account(), password:randomUUID().slice(0,8)}, b = account();
try {
  for (let i = 0; i < 50; i++) {
    if (await fetch(base + "/health").then(r => r.ok).catch(() => false)) break;
    await wait(100);
  }
  for (const [body, status] of [["{", 400], [JSON.stringify({ name: "x".repeat(1048576) }), 413]]) {
    const response = await fetch(base + "/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" }, body
    });
    assert.equal(response.status, status);
  }
  for (const path of ["dashboard", "profile", "wishlist", "admin/cards"])
    await request(path, null, "GET", undefined, 401);
  for (const field of ["name", "email", "password"])
    await request("auth/register", null, "POST", { ...a, [field]: [a[field]] }, 400);
  const cards = (await request("cards")).cards;
  assert.ok(cards.length >= 5447);
  assert.equal((await request("cards?expansion=CRZ")).cards.length, 230);
  assert.equal((await request("cards?expansion=SIT")).cards.length, 245);
  assert.equal((await request("cards?expansion=30C")).cards.length, 191);
  assert.deepEqual(cards.find(c => c.id === "30C-CC11").types, ["Lightning", "Metal"]);
  assert.equal((await request("cards?expansion=LOR")).cards.length, 247);
  assert.equal((await request("cards?expansion=SVI")).cards.length, 258);
  assert.equal(cards.find(c => c.id === "LOR-TG5").name, "Pikachu");
  assert.equal(cards.find(c => c.id === "LOR-001").name, "Oddish");
  assert.equal(cards.find(c => c.id === "SVI-001").name, "Pineco");
  assert.equal(cards.filter(c => c.expansion_code === "DLR" && c.types.length).length, 114);
  assert.deepEqual(cards.find(c => c.id === "DLR-001").types, ["Grass"]);
  const id = "LOR-TG5";
  await request("collection", null, "GET", undefined, 401);
  for (const email of ["no-at.example.org","@example.org","a@@example.org","a@domain","a@x..org"])
    await request("auth/register", null, "POST", {...a,email}, 400);
  for (const password of ["1234567","        ","1234567 ","😀😀😀😀","x".repeat(73)])
    await request("auth/register", null, "POST", {...a,password}, 400);
  await request("auth/register", null, "POST", a, 201);
  await request("auth/register", null, "POST", {...a,email:" "+a.email.toUpperCase()+" "}, 409);
  await request("auth/register", null, "POST", a, 409);
  const session = await request("auth/login", null, "POST", a);
  let token = session.accessToken;
  const other = (await request("auth/register", null, "POST", b, 201)).accessToken;
  assert.equal((await request("profile", token, "PATCH", { name: "Zaa" })).user.name, "Zaa");
  await request("profile", token, "PATCH", { name: {} }, 400);
  assert.equal((await request("profile", token)).user.name, "Zaa");
  assert.equal((await request("profile", other)).user.name, b.name);
  for (const method of ["PUT", "DELETE"])
    await request("admin/cards/unknown", token, method, {}, 403);
  await request("admin/cards", token, "POST", {}, 403);
  for (const kind of ["wishlist", "collection"]) {
    await request(kind + "/unknown", token, "POST", {}, 404);
    await request(kind + "/" + id, token, "POST");
    await request(kind + "/" + id, token, "POST");
    assert.deepEqual((await request(kind, token)).cards.map(c => c.id), [id]);
    await request(kind + "/" + id, other, "DELETE");
    assert.equal((await request(kind, token)).cards[0].id, id);
    assert.equal((await request(kind, other)).cards.length, 0);
    const path = kind + "/" + id;
    const readNote = async () => (await request(kind, token)).cards[0].note;
    assert.equal(await readNote(), kind === "collection" ? "wishlist" : "");
    await request(path, null, "PATCH", { note: "abc" }, 401);
    await request(path, other, "PATCH", { note: "abc" }, 404);
    for (const note of [null, {}, "x".repeat(201), "\0", "\ud800"])
      await request(path, token, "PATCH", { note }, 400);
    await request(path, token, "PATCH", { note: "x".repeat(200) });
    assert.equal(await readNote(), "x".repeat(200));
    await request(path, token, "PATCH", { note: "" });
    assert.equal(await readNote(), "");
    await request(path, token, "PATCH", { note: "  " + kind + "  " });
    await request(path, token, "POST");
    assert.equal(await readNote(), kind);
  }
  assert.equal((await request("wishlist", token)).cards.length, 0);
  assert.equal((await request("dashboard", token)).wishlistCount, 0);
  await request("wishlist/" + id, token, "POST", {}, 409);
  await request("wishlist/" + id, other, "POST");
  await request("collection/" + id, token, "POST");
  assert.equal((await request("wishlist", other)).cards[0].id, id);
  assert.equal((await request("dashboard", token)).recentCards[0].id, id);
  for (const extra of ["LOR-005", "SVI-005", "DLR-005", "CRZ-GG1", "30C-B", "30C-R", "30C-G", "SIT-TG5"])
    await request("collection/" + extra, token, "POST");
  const stats = await request("dashboard", token);
  assert.equal(stats.collectionCount, 9);
  assert.equal(stats.expansionCount, 6);
  for (const extra of ["LOR-005", "SVI-005", "DLR-005", "CRZ-GG1", "30C-B", "30C-R", "30C-G", "SIT-TG5"])
    await request("collection/" + extra, token, "DELETE");
  const owner = session.user.id;
  const second = (await request("auth/me", other)).user.id;
  const count = async (table, userId) => (await pool.query(
    "SELECT 1 FROM " + table + " WHERE user_id=$1 AND card_id=$2", [userId, id]
  )).rowCount;
  await request("collection", session.refreshToken, "GET", undefined, 401);
  for (const kind of ["collection", "wishlist"]) {
    for (const method of ["POST", "PATCH", "DELETE"])
      await request(kind + "/" + id, null, method, {}, 401);
  }
  for (const kind of ["cards", "expansions"]) {
    for (const method of ["POST", "PUT", "DELETE"]) {
      const route = "admin/" + kind + (method === "POST" ? "" : "/unknown");
      await request(route, null, method, {}, 401);
      await request(route, token, method, {}, 403);
    }
  }
  assert.equal(await count("wishlist_entries", owner), 0);
  assert.equal(await count("collection_entries", owner), 1);
  assert.equal(await count("wishlist_entries", second), 1);
  const fresh = await request("auth/refresh", null, "POST", {refreshToken: session.refreshToken});
  assert.notEqual(fresh.refreshToken, session.refreshToken);
  await request("collection", token, "GET", undefined, 401);
  for (const kind of ["collection", "wishlist"]) {
    await request(kind + "/" + id, fresh.accessToken, "DELETE");
    assert.equal((await request(kind, fresh.accessToken)).cards.length, 0);
  }
  assert.equal(await count("collection_entries", owner), 0);
  for (const kind of ["wishlist","collection"]) {
    const table = kind + "_entries";
    const path = kind + "/" + id;
    await request(path, other, "POST");
    await request(path, fresh.accessToken, "POST");
    await request(path, other, "PATCH", {note:"B"});
    await request(path, fresh.accessToken, "DELETE");
    assert.equal(await count(table, owner), 0);
    assert.equal(await count(table, second), 1);
    assert.equal((await request(kind, other)).cards[0].note, "B");
    await request(path, other, "DELETE");
    assert.equal(await count(table, second), 0);
    assert.equal((await pool.query("SELECT 1 FROM pokemon_cards WHERE id=$1",[id])).rowCount, 1);
    console.log(kind, "SQL delete and owner isolation passed");
  }
  const sibling = await request("auth/login", null, "POST", a);
  await request("auth/logout", null, "POST", {refreshToken: fresh.refreshToken});
  await request("collection/"+id, fresh.accessToken, "POST", {}, 401);
  await request("auth/me", sibling.accessToken);
  for (const refreshToken of [fresh.refreshToken, session.refreshToken])
    await request("auth/refresh", null, "POST", {refreshToken}, 401);
  token = (await request("auth/login", null, "POST", a)).accessToken;
  await request("admin/expansions", token, "GET", undefined, 403);
  await pool.query("UPDATE users SET role='admin' WHERE email=$1",[b.email]);
  const admin = (await request("auth/login", null, "POST", b)).accessToken;
  const code = "QA" + randomUUID().slice(0,8);
  const card = {id:code+"-1",name:"Trial",expansionCode:code,cardNumber:1,
    category:"Trainer",types:[],rarity:"Common",imageUrl:"https://example.org/card.png"};
  const sets = "admin/expansions", setPath = sets+"/"+code, path = "admin/cards/"+card.id;
  const find = async () => (await request("cards?search="+card.id)).cards[0];
  try {
    await request(sets,admin,"POST",{code,name:"Test"},201);
    await request(sets,admin,"POST",{code,name:"Test"},409);
    for (const fields of [
      {name:"a"}, {id:"a"}, {cardNumber:2}, {category:"a"}, {types:["a"]}, {rarity:"a"},
      {imageUrl:null}, {imageUrl:undefined}, {imageUrl:""}, {category:"Pokemon",types:[]},
      {cardNumber:-1}, {cardNumber:2147483648}, {cardNumber:1.5},
      {name:" "}, {category:"x".repeat(31)}, {rarity:"x".repeat(61)},
      {id:"bad code"}, {types:["x".repeat(51)]}, {imageUrl:false},
      {imageUrl:"http://example.org/card.png"}, {imageUrl:"https://user@example.org/a"},
      {imageUrl:"https:///missing-host"}, {imageUrl:"https://example.org/a b"}
    ]) await request("admin/cards",admin,"POST",{...card,...fields},400);
    await request("admin/cards",admin,"POST",card,201);
    await request("admin/cards",admin,"POST",card,409);
    await request(setPath,admin,"PUT",{name:"Updated"});
    assert.equal((await find()).expansion_name,"Updated");
    assert.deepEqual(await request(sets+"?search="+code,admin),[{code,name:"Updated",total:1}]);
    await request(setPath,admin,"DELETE",undefined,409);
    await request(path,admin,"PUT",{...card,imageUrl:0},400);
    await request(path,admin,"PUT",{...card,name:"Updated card"});
    assert.equal((await find()).name,"Updated card");
    for (const kind of ["wishlist","collection"]) {
      await request(kind+"/"+card.id,token,"POST");
      await request(path,admin,"DELETE",undefined,409);
      await request(kind+"/"+card.id,token,"DELETE");
    }
    await request(path,admin,"DELETE");
    assert.equal(await find(),undefined);
    await request(setPath,admin,"DELETE");
    assert.deepEqual(await request(sets+"?search="+code,admin),[]);
    await pool.query("UPDATE users SET role='user' WHERE email=$1",[b.email]);
    await request(sets,admin,"GET",undefined,401);
    console.log("Session rotation, logout, role checks and anonymous write denial passed");
  } finally {
    await pool.query("DELETE FROM users WHERE email=$1",[a.email]);
    await pool.query("DELETE FROM pokemon_cards WHERE id=$1 AND expansion_code=$2",[card.id,code]);
    await pool.query("DELETE FROM expansions WHERE code=$1",[code]);
  }
  console.log("API checks passed");
} finally {
  server.kill();
  await pool.query("DELETE FROM users WHERE email IN ($1,$2)", [a.email,b.email]);
  await pool.end();
}
