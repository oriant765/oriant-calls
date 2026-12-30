import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getPool } from "@/lib/db";
import { createSession } from "@/lib/auth";

const schema = z.object({
  email: z.string().trim().email().max(320),
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_]+$/, "Ник: 3–24 символа, латиница, цифры и _"),
  password: z.string().min(10).max(128),
  displayName: z.string().trim().max(80).optional().default(""),
});

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Проверьте email и пароль. Пароль должен содержать минимум 10 символов." }, { status: 400 });
    const email = parsed.data.email.toLowerCase();
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const result = await getPool().query(
      "INSERT INTO public.oriant_calls_users (email, password_hash, display_name, username) VALUES ($1, $2, $3, $4) RETURNING id, email, display_name, username",
      [email, passwordHash, parsed.data.displayName, parsed.data.username],
    );
    await createSession(result.rows[0].id);
    return NextResponse.json({ user: result.rows[0] }, { status: 201 });
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return NextResponse.json({ error: "Email или ник уже занят. Выберите другой." }, { status: 409 });
    }
    console.error("register failed", error);
    return NextResponse.json({ error: "Не удалось создать аккаунт. Попробуйте позже." }, { status: 500 });
  }
}
