import { getPool } from "@/lib/db";

export async function expireEmptyRooms() {
  const db = getPool();
  await db.query(
    `UPDATE public.oriant_calls_rooms r
        SET empty_since = CASE
          WHEN EXISTS (
            SELECT 1 FROM public.oriant_calls_participants p
             WHERE p.room_id = r.id AND p.left_at IS NULL
               AND p.last_seen_at > now() - interval '45 seconds'
          ) THEN NULL
          ELSE COALESCE(
            r.empty_since,
            GREATEST(
              r.created_at,
              COALESCE(
                (SELECT max(p.last_seen_at) + interval '45 seconds'
                   FROM public.oriant_calls_participants p
                  WHERE p.room_id = r.id),
                r.created_at
              )
            )
          )
        END
      WHERE r.status = 'active' AND r.expires_at > now()`
  );
  const closed = await db.query(
    `UPDATE public.oriant_calls_rooms r
        SET status = 'closed', ended_at = now()
      WHERE r.status = 'active'
        AND r.empty_since <= now() - interval '2 minutes'
        AND NOT EXISTS (
          SELECT 1 FROM public.oriant_calls_participants p
           WHERE p.room_id = r.id AND p.left_at IS NULL
             AND p.last_seen_at > now() - interval '45 seconds'
        )
      RETURNING r.id`
  );
  return closed.rowCount || 0;
}
