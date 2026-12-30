import { Pool } from "pg";

const globalForPg = globalThis as unknown as { oriantCallsPool?: Pool };

export function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured");
  }
  if (!globalForPg.oriantCallsPool) {
    globalForPg.oriantCallsPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      application_name: "oriant-calls",
    });
  }
  return globalForPg.oriantCallsPool;
}
