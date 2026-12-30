import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { getPool } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { expireEmptyRooms } from "@/lib/rooms";

type Context = { params: Promise<{ code: string }> };
const joinSchema = z.object({ displayName: z.string().trim().max(80).optional().default("") });

export async function GET(_request: Request, context: Context) {
  try {
    const { code } = await context.params;
    await expireEmptyRooms();
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) return NextResponse.json({ error: "Ссылка недействительна." }, { status: 404 });
    const result = await getPool().query(
      `SELECT r.id, r.title, r.status, r.max_participants, r.expires_at,
              COALESCE(NULLIF(u.username, ''), u.display_name) AS host_name,
              (SELECT count(*)::int FROM public.oriant_calls_participants p WHERE p.room_id = r.id AND p.left_at IS NULL AND p.last_seen_at > now() - interval '45 seconds') AS people
         FROM public.oriant_calls_rooms r
         JOIN public.oriant_calls_users u ON u.id = r.created_by
        WHERE r.invite_code = $1 AND r.expires_at > now()
        LIMIT 1`,
      [code],
    );
    if (!result.rows[0] || result.rows[0].status !== "active") return NextResponse.json({ error: "Комната не найдена или уже закрыта." }, { status: 404 });
    return NextResponse.json({ room: result.rows[0] });
  } catch (error) {
    console.error("room lookup failed", error);
    return NextResponse.json({ error: "Не удалось открыть комнату." }, { status: 500 });
  }
}

export async function POST(request: Request, context: Context) {
  const client = await getPool().connect();
  try {
    const { code } = await context.params;
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) return NextResponse.json({ error: "Ссылка недействительна." }, { status: 404 });
    const parsed = joinSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Некорректное имя участника." }, { status: 400 });
    const user = await getCurrentUser();
    const displayName = user?.username || parsed.data.displayName;
    if (!displayName) return NextResponse.json({ error: "Введите имя участника." }, { status: 400 });
    await expireEmptyRooms();
    await client.query("BEGIN");
    const found = await client.query(
      "SELECT id, max_participants FROM public.oriant_calls_rooms WHERE invite_code = $1 AND status = 'active' AND expires_at > now() FOR UPDATE",
      [code],
    );
    const target = found.rows[0];
    if (!target) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Комната не найдена или уже закрыта." }, { status: 404 });
    }
    await client.query("UPDATE public.oriant_calls_rooms SET empty_since = NULL WHERE id = $1", [target.id]);
    const count = await client.query(
      "SELECT count(*)::int AS total FROM public.oriant_calls_participants WHERE room_id = $1 AND left_at IS NULL",
      [target.id],
    );
    if (count.rows[0].total >= target.max_participants) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "В комнате уже максимальное количество участников." }, { status: 409 });
    }
    const token = randomBytes(32).toString("base64url");
    const inserted = await client.query(
      `INSERT INTO public.oriant_calls_participants (room_id, display_name, participant_token_hash)
       VALUES ($1, $2, $3) RETURNING id, display_name, joined_at`,
      [target.id, displayName, (await import("node:crypto")).createHash("sha256").update(token).digest("hex")],
    );
    await client.query("COMMIT");
    return NextResponse.json({ participant: inserted.rows[0], participantToken: token }, { status: 201 });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("room join failed", error);
    return NextResponse.json({ error: "Не удалось присоединиться к комнате." }, { status: 500 });
  } finally {
    client.release();
  }
}
