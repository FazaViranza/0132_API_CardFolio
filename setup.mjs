import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
const secret = () => randomBytes(32).toString("hex");
const password = secret();
const config = [
  "POSTGRES_PASSWORD=" + password,
  "DATABASE_URL=postgres://cardfolio:" + password + "@localhost:5432/cardfolio",
  "JWT_ACCESS_SECRET=" + secret(),
  "JWT_REFRESH_SECRET=" + secret()
];
try {
  writeFileSync(new URL(".env", import.meta.url), config.join("\n") + "\n", { flag: "wx", mode: 0o600 });
  console.log("Created .env for local development.");
} catch (error) {
  if (error.code !== "EEXIST") throw error;
  console.log("Keeping existing .env");
}
