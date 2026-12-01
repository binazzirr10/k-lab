import { currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { activePlan } from "@/lib/plans";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { loadUniversityLab } from "@/lib/university-lab";
import { labSchema } from "@/lib/university-schema";

const revisionSchema = z.string().regex(/^".+"$/).transform((value) => value.slice(1, -1))
  .pipe(z.union([z.literal("new"), z.iso.datetime({ offset: true })]));

export async function PUT(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Нужно войти." }, { status: 401 });
  const parsed = labSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Некорректные данные." }, { status: 400 });

  const { saved, planner } = parsed.data;
  if (planner && activePlan(user.publicMetadata).plan !== "pro_plus") {
    return NextResponse.json({ error: "Эти инструменты доступны в Pro+." }, { status: 403 });
  }
  const match = request.headers.get("If-Match");
  if (match === null) return NextResponse.json({ error: "Обнови страницу и попробуй ещё раз." }, { status: 428 });
  const revision = revisionSchema.safeParse(match);
  if (!revision.success) {
    return NextResponse.json({ error: "Некорректные данные." }, { status: 400 });
  }

  try {
    const supabase = await createServerSupabaseClient();
    const lab = supabase.from("university_lab");
    const changes = { saved, ...(planner && { planner }) };
    const update = revision.data === "new"
      ? lab.upsert({ user_id: user.id, ...changes }, { onConflict: "user_id", ignoreDuplicates: true })
      : lab.update(changes).eq("user_id", user.id).eq("updated_at", revision.data);
    const { data, error } = await update.select("updated_at").maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return NextResponse.json({ ok: true, revision: data.updated_at });

    const current = await loadUniversityLab(user.id);
    if (!current.connected) throw new Error("Could not reload the current lab");
    return NextResponse.json({
      saved: current.saved, ...(planner && { planner: current.planner }), revision: current.revision,
    }, { status: 412 });
  } catch (error) {
    console.error("University Lab: save failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Не удалось сохранить." }, { status: 502 });
  }
}
