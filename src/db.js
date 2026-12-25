import pg from "pg";

const { Pool } = pg;
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required");
}

const hosted = Boolean(process.env.VERCEL);
const tls = hosted || process.env.DATABASE_SSL === "true";
if (tls && [...new URL(process.env.DATABASE_URL).searchParams.keys()].some(k => /^ssl/i.test(k))) {
  throw new Error("Remove ssl query parameters and configure verified TLS via DATABASE_SSL instead");
}
if (hosted) {
  const { JWT_ACCESS_SECRET: access, JWT_REFRESH_SECRET: refresh } = process.env;
  if (!access || !refresh || access.length < 32 || refresh.length < 32 || access === refresh)
    throw new Error("Configure two independent JWT secrets");
}

export const pool = new Pool({
  max: hosted ? 2 : 10,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 10000,
  connectionString: process.env.DATABASE_URL,
  ssl: tls ? { rejectUnauthorized: true,
    ...(process.env.DATABASE_CA ? { ca: process.env.DATABASE_CA.replace(/\\n/g, "\n") } : {})
  } : false
});

export async function query(text, params = []) {
  return pool.query(text, params);
}
