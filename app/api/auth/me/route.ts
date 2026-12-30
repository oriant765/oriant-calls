import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();
    return NextResponse.json({ user });
  } catch (error) {
    console.error("session lookup failed", error);
    return NextResponse.json({ error: "Не удалось проверить сессию." }, { status: 500 });
  }
}
