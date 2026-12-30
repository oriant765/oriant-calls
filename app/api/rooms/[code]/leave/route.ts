import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getPool } from "@/lib/db";

const schema = z.object({ participantToken:z.string().min(30).max(128) });

export async function DELETE(request:Request, context:{params:Promise<{code:string}>}) {
  try {
    const {code}=await context.params;
    const parsed=schema.safeParse(await request.json());
    if(!parsed.success)return NextResponse.json({error:"Недействительная сессия участника."},{status:400});
    const tokenHash=createHash("sha256").update(parsed.data.participantToken).digest("hex");
    const result=await getPool().query(
      `UPDATE public.oriant_calls_participants p
          SET left_at=now(), last_seen_at=now()
         FROM public.oriant_calls_rooms r
        WHERE p.room_id=r.id AND r.invite_code=$1 AND p.participant_token_hash=$2 AND p.left_at IS NULL
        RETURNING p.id`,
      [code,tokenHash],
    );
    if (result.rowCount) {
      await getPool().query(
        `UPDATE public.oriant_calls_rooms r
            SET empty_since = CASE WHEN EXISTS (
              SELECT 1 FROM public.oriant_calls_participants p
               WHERE p.room_id = r.id AND p.left_at IS NULL
                 AND p.last_seen_at > now() - interval '45 seconds'
            ) THEN NULL ELSE now() END
          WHERE r.invite_code = $1 AND r.status = 'active'`,
        [code],
      );
    }
    return NextResponse.json({ok:true,left:Boolean(result.rowCount)});
  }catch(error){
    console.error("room leave failed",error);
    return NextResponse.json({error:"Не удалось завершить подключение."},{status:500});
  }
}
