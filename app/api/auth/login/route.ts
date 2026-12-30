import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getPool } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { checkAuthRateLimit, clearAuthFailures, recordAuthFailure } from "@/lib/rate-limit";

const schema = z.object({ email: z.string().trim().email().max(320), password: z.string().min(1).max(128) });

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Неверный email или пароль." }, { status: 400 });
    const email = parsed.data.email.toLowerCase();
    const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const rateKey = `${email}:${clientIp}`;
    if (await checkAuthRateLimit(rateKey)) return NextResponse.json({ error: "Слишком много попыток. Попробуйте через 15 минут." }, { status: 429 });
    const result = await getPool().query(
      "SELECT id, email, display_name, username, password_hash FROM public.oriant_calls_users WHERE email_normalized = $1 LIMIT 1",
      [email],
    );
    const user = result.rows[0];
    const valid = user ? await bcrypt.compare(parsed.data.password, user.password_hash) : false;
    if (!valid) {
      await recordAuthFailure(rateKey);
      return NextResponse.json({ error: "Неверный email или пароль." }, { status: 401 });
    }
    await clearAuthFailures(rateKey);
    await createSession(user.id);
    return NextResponse.json({ user: { id: user.id, email: user.email, display_name: user.display_name, username: user.username } });
  } catch (error) {
    console.error("login failed", error);
    return NextResponse.json({ error: "Не удалось выполнить вход. Попробуйте позже." }, { status: 500 });
  }
}
