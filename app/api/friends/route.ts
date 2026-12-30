import { NextResponse } from "next/server";
import { z } from "zod";
import { getPool } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const addSchema = z.object({ identifier: z.string().trim().min(1).max(254) });
const actionSchema = z.object({ requestId: z.string().uuid(), action: z.enum(["accept", "decline"]) });

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Требуется вход в аккаунт." }, { status: 401 });
    const db = getPool();
    const [friends, incoming, outgoing, rooms] = await Promise.all([
      db.query(`SELECT u.id, u.username, u.display_name
        FROM public.oriant_calls_friendships f
        JOIN public.oriant_calls_users u ON u.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
        WHERE f.status = 'accepted' AND (f.requester_id = $1 OR f.addressee_id = $1)
        ORDER BY COALESCE(u.username, u.display_name)`, [user.id]),
      db.query(`SELECT f.id, u.username, u.display_name, u.email
        FROM public.oriant_calls_friendships f JOIN public.oriant_calls_users u ON u.id = f.requester_id
        WHERE f.addressee_id = $1 AND f.status = 'pending' ORDER BY f.created_at DESC`, [user.id]),
      db.query(`SELECT f.id, u.username, u.display_name
        FROM public.oriant_calls_friendships f JOIN public.oriant_calls_users u ON u.id = f.addressee_id
        WHERE f.requester_id = $1 AND f.status = 'pending' ORDER BY f.created_at DESC`, [user.id]),
      db.query(`SELECT r.id, r.invite_code, r.title, r.max_participants, r.created_at,
          COALESCE(NULLIF(u.username, ''), u.display_name) AS host_name,
          (SELECT count(*)::int FROM public.oriant_calls_participants p WHERE p.room_id = r.id AND p.left_at IS NULL AND p.last_seen_at > now() - interval '45 seconds') AS people
        FROM public.oriant_calls_rooms r JOIN public.oriant_calls_users u ON u.id = r.created_by
        JOIN public.oriant_calls_friendships f ON f.status = 'accepted'
          AND ((f.requester_id = $1 AND f.addressee_id = r.created_by) OR (f.addressee_id = $1 AND f.requester_id = r.created_by))
        WHERE r.status = 'active' AND r.expires_at > now()
        ORDER BY r.created_at DESC LIMIT 50`, [user.id]),
    ]);
    return NextResponse.json({ friends: friends.rows, incoming: incoming.rows, outgoing: outgoing.rows, rooms: rooms.rows });
  } catch (error) {
    console.error("friends list failed", error);
    return NextResponse.json({ error: "Не удалось загрузить друзей." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Требуется вход в аккаунт." }, { status: 401 });
    const parsed = addSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Введите никнейм или почту." }, { status: 400 });
    const identifier = parsed.data.identifier.trim();
    const isEmail = identifier.includes("@");
    const found = await getPool().query(
      `SELECT id, username, display_name FROM public.oriant_calls_users
       WHERE ${isEmail ? "lower(COALESCE(email_normalized, email)) = lower($1)" : "lower(username) = lower($1)"}
       LIMIT 1`,
      [identifier],
    );
    const target = found.rows[0];
    if (!target) return NextResponse.json({ error: "Аккаунт с таким никнеймом или почтой не найден." }, { status: 404 });
    if (target.id === user.id) return NextResponse.json({ error: "Нельзя добавить самого себя." }, { status: 400 });
    const db = getPool();
    const existing = await db.query(
      "SELECT id, requester_id, addressee_id, status FROM public.oriant_calls_friendships WHERE (requester_id=$1 AND addressee_id=$2) OR (requester_id=$2 AND addressee_id=$1) LIMIT 1",
      [user.id, target.id],
    );
    if (existing.rows[0]) {
      const row = existing.rows[0];
      if (row.status === "accepted") return NextResponse.json({ error: "Вы уже друзья." }, { status: 409 });
      if (row.status === "pending") return NextResponse.json({ error: row.requester_id === user.id ? "Заявка уже отправлена." : "Этот пользователь уже отправил вам заявку — примите её во входящих." }, { status: 409 });
      if (row.requester_id === user.id) {
        await db.query("UPDATE public.oriant_calls_friendships SET status='pending', updated_at=now() WHERE id=$1", [row.id]);
      } else {
        await db.query("UPDATE public.oriant_calls_friendships SET status='pending', updated_at=now() WHERE id=$1", [row.id]);
        return NextResponse.json({ message: "Заявка отправлена. Пользователь сможет принять её." }, { status: 201 });
      }
    } else {
      await db.query("INSERT INTO public.oriant_calls_friendships (requester_id, addressee_id) VALUES ($1,$2)", [user.id, target.id]);
    }
    return NextResponse.json({ message: "Заявка отправлена." }, { status: 201 });
  } catch (error) {
    console.error("friend request failed", error);
    return NextResponse.json({ error: "Не удалось отправить заявку." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Требуется вход в аккаунт." }, { status: 401 });
    const parsed = actionSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Некорректная заявка." }, { status: 400 });
    const result = await getPool().query(
      "UPDATE public.oriant_calls_friendships SET status=$1, updated_at=now() WHERE id=$2 AND addressee_id=$3 AND status='pending' RETURNING id",
      [parsed.data.action === "accept" ? "accepted" : "declined", parsed.data.requestId, user.id],
    );
    if (!result.rowCount) return NextResponse.json({ error: "Заявка не найдена или уже обработана." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("friend request action failed", error);
    return NextResponse.json({ error: "Не удалось обработать заявку." }, { status: 500 });
  }
}
