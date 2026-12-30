import { createHash } from "node:crypto";
import { getPool } from "@/lib/db";

export async function checkAuthRateLimit(identifier: string) {
  const key = createHash("sha256").update(identifier.toLowerCase()).digest("hex");
  const pool = getPool();
  const result = await pool.query(
    `INSERT INTO public.oriant_calls_auth_attempts (identifier_hash, attempts, window_started_at)
     VALUES ($1, 0, now())
     ON CONFLICT (identifier_hash) DO UPDATE SET
       attempts = CASE WHEN public.oriant_calls_auth_attempts.window_started_at < now() - interval '15 minutes' THEN 0 ELSE public.oriant_calls_auth_attempts.attempts END,
       window_started_at = CASE WHEN public.oriant_calls_auth_attempts.window_started_at < now() - interval '15 minutes' THEN now() ELSE public.oriant_calls_auth_attempts.window_started_at END,
       blocked_until = CASE WHEN public.oriant_calls_auth_attempts.blocked_until < now() THEN NULL ELSE public.oriant_calls_auth_attempts.blocked_until END
     RETURNING attempts, blocked_until`,
    [key],
  );
  const row = result.rows[0];
  return Boolean(row.blocked_until && new Date(row.blocked_until).getTime() > Date.now()) || row.attempts >= 10;
}

export async function recordAuthFailure(identifier: string) {
  const key = createHash("sha256").update(identifier.toLowerCase()).digest("hex");
  await getPool().query(
    `INSERT INTO public.oriant_calls_auth_attempts (identifier_hash, attempts, window_started_at)
     VALUES ($1, 1, now())
     ON CONFLICT (identifier_hash) DO UPDATE SET
       attempts = CASE WHEN public.oriant_calls_auth_attempts.window_started_at < now() - interval '15 minutes' THEN 1 ELSE public.oriant_calls_auth_attempts.attempts + 1 END,
       window_started_at = CASE WHEN public.oriant_calls_auth_attempts.window_started_at < now() - interval '15 minutes' THEN now() ELSE public.oriant_calls_auth_attempts.window_started_at END,
       blocked_until = CASE WHEN (CASE WHEN public.oriant_calls_auth_attempts.window_started_at < now() - interval '15 minutes' THEN 1 ELSE public.oriant_calls_auth_attempts.attempts + 1 END) >= 10 THEN now() + interval '15 minutes' ELSE public.oriant_calls_auth_attempts.blocked_until END`,
    [key],
  );
}

export async function clearAuthFailures(identifier: string) {
  const key = createHash("sha256").update(identifier.toLowerCase()).digest("hex");
  await getPool().query("DELETE FROM public.oriant_calls_auth_attempts WHERE identifier_hash = $1", [key]);
}
