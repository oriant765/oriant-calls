import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getPool } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { expireEmptyRooms } from "@/lib/rooms";

const schema = z.object({ title: z.string().trim().min(1).max(80), maxParticipants: z.number().int().min(2).max(32).optional().default(8) });

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Требуется вход в аккаунт." }, { status: 401 });
    await expireEmptyRooms();
    const result = await getPool().query(
      `SELECT r.id, r.invite_code, r.title, r.status, r.max_participants, r.created_at,
              (SELECT count(*)::int FROM public.oriant_calls_participants p WHERE p.room_id = r.id AND p.left_at IS NULL AND p.last_seen_at > now() - interval '45 seconds') AS people
         FROM public.oriant_calls_rooms r
        WHERE r.created_by = $1 AND r.status = 'active' AND r.expires_at > now()
        ORDER BY r.created_at DESC LIMIT 100`,
      [user.id],
    );
    return NextResponse.json({ rooms: result.rows });
  } catch (error) {
    console.error("rooms list failed", error);
    return NextResponse.json({ error: "Не удалось загрузить комнаты." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Требуется вход в аккаунт." }, { status: 401 });
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Укажите название комнаты (до 80 символов)." }, { status: 400 });
    const inviteCode = randomBytes(18).toString("base64url");
    const result = await getPool().query(
      `INSERT INTO public.oriant_calls_rooms (invite_code, title, created_by, max_participants)
       VALUES ($1, $2, $3, $4)
       RETURNING id, invite_code, title, status, max_participants, created_at`,
      [inviteCode, parsed.data.title, user.id, parsed.data.maxParticipants],
    );
    return NextResponse.json({ room: { ...result.rows[0], people: 0 } }, { status: 201 });
  } catch (error) {
    console.error("room create failed", error);
    return NextResponse.json({ error: "Не удалось создать комнату." }, { status: 500 });
  }
}
