import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { getPool } from "@/lib/db";

export const SESSION_COOKIE = "oriant_calls_session";
const SESSION_DAYS = 30;

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const h = await headers();
  const agent = h.get("user-agent")?.slice(0, 500) ?? null;
  await getPool().query(
    "INSERT INTO public.oriant_calls_sessions (user_id, token_hash, expires_at, user_agent) VALUES ($1, $2, $3, $4)",
    [userId, hashToken(token), expiresAt, agent],
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getCurrentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 128) return null;
  const result = await getPool().query(
    `SELECT u.id, u.email, u.display_name, u.username
       FROM public.oriant_calls_sessions s
       JOIN public.oriant_calls_users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()
      LIMIT 1`,
    [hashToken(token)],
  );
  return result.rows[0] ?? null;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await getPool().query("DELETE FROM public.oriant_calls_sessions WHERE token_hash = $1", [hashToken(token)]);
  }
  jar.set(SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}
