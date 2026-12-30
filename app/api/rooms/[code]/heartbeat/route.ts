import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getPool } from "@/lib/db";

const schema = z.object({ participantToken: z.string().min(30).max(128) });

export async function POST(request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Недействительная сессия участника." }, { status: 400 });
    const hash = createHash("sha256").update(parsed.data.participantToken).digest("hex");
    const result = await getPool().query(
      `UPDATE public.oriant_calls_participants p SET last_seen_at=now()
       FROM public.oriant_calls_rooms r
       WHERE p.room_id=r.id AND r.invite_code=$1 AND p.participant_token_hash=$2 AND p.left_at IS NULL
       RETURNING p.id, p.room_id`,
      [code, hash],
    );
    if (result.rows[0]) await getPool().query("UPDATE public.oriant_calls_rooms SET empty_since = NULL WHERE id = $1 AND status = 'active'", [result.rows[0].room_id]);
    return NextResponse.json({ ok: Boolean(result.rowCount) }, { status: result.rowCount ? 200 : 404 });
  } catch (error) {
    console.error("room heartbeat failed", error);
    return NextResponse.json({ error: "Не удалось обновить присутствие." }, { status: 500 });
  }
}
