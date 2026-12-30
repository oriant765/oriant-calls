import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getPool } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const schema = z.object({ participantToken: z.string().min(30).max(128) });

function sign(payload: Record<string, unknown>, secret: string) {
  const header = Buffer.from(JSON.stringify({ alg:"HS256", typ:"JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const data = header + "." + body;
  const signature = requireHmac(data, secret);
  return data + "." + signature;
}
function requireHmac(data: string, secret: string) {
  return createHash("sha256").update(secret + "." + data).digest("base64url");
}

export async function POST(request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error:"Войдите в аккаунт, чтобы получить доступ к звонку." }, { status:401 });
    const { code } = await context.params;
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error:"Сессия участника недействительна." }, { status:400 });
    const hash = createHash("sha256").update(parsed.data.participantToken).digest("hex");
    const result = await getPool().query(
      `SELECT p.id, p.display_name, r.invite_code, r.status
         FROM public.oriant_calls_participants p
         JOIN public.oriant_calls_rooms r ON r.id = p.room_id
        WHERE p.participant_token_hash = $1 AND r.invite_code = $2
          AND p.left_at IS NULL AND r.status = 'active' AND r.expires_at > now()
        LIMIT 1`,
      [hash, code],
    );
    const participant = result.rows[0];
    if (!participant) return NextResponse.json({ error:"Участник не найден. Войдите в комнату заново." }, { status:404 });
    const secret = process.env.SIGNALING_SECRET;
    if (!secret || secret.length < 32) return NextResponse.json({ error:"Голосовой сервер пока не настроен." }, { status:503 });
    const now = Math.floor(Date.now()/1000);
    const token = sign({ sub:participant.id, participantId:participant.id, displayName:participant.display_name, room:code, iat:now, exp:now+60*60 }, secret);
    return NextResponse.json({ token, signalingUrl:process.env.NEXT_PUBLIC_SIGNALING_URL || null });
  } catch (error) {
    console.error("signaling token failed", error);
    return NextResponse.json({ error:"Не удалось подключиться к голосовому серверу." }, { status:500 });
  }
}
