import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  sourceExcerptGrounding,
  strategicPlanReviewSessionSchema,
} from "@/lib/import/strategic-plan/strategic-plan-import-schema";
import { prepareIncludedRecommendations } from "@/lib/import/strategic-plan/strategic-plan-content-hash";
import { applyStrategicPlanImport } from "@/lib/import/strategic-plan/apply-strategic-plan-import";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = strategicPlanReviewSessionSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid Strategic Plan review session.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const session = parsed.data;

  // This authenticated query enforces the table's RLS before privileged
  // transaction code is allowed to touch the document.
  const { data: document, error: documentError } = await supabase
    .from("strategic_plan_documents")
    .select(
      "id, source_text, active_import_batch_id, document_status, import_review_stage"
    )
    .eq("id", session.documentId)
    .single();
  if (documentError || !document) {
    return NextResponse.json(
      { error: documentError?.message ?? "Strategic Plan document not found." },
      { status: documentError?.code === "PGRST116" ? 404 : 403 }
    );
  }
  if (document.active_import_batch_id !== session.importBatchId) {
    return NextResponse.json(
      { error: "This review session is stale or has been replaced." },
      { status: 409 }
    );
  }

  try {
    const serverRows = session.recommendations.map((row) => ({
      ...row,
      // Never trust client grounding metadata.
      grounding: sourceExcerptGrounding(
        document.source_text ?? "",
        row.source_excerpt
      ),
    }));
    const recommendations = prepareIncludedRecommendations(serverRows);
    if (recommendations.length === 0) {
      return NextResponse.json(
        { error: "Select at least one recommendation to import." },
        { status: 400 }
      );
    }

    const result = await applyStrategicPlanImport({
      documentId: session.documentId,
      importBatchId: session.importBatchId,
      userId: user.id,
      userEmail: user.email ?? null,
      userFullName:
        typeof user.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name
          : null,
      recommendations,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Strategic Plan import failed.";
    const validation =
      /identical normalized content|cannot be finalized/i.test(message);
    const stale = /stale|newer extraction/i.test(message);
    return NextResponse.json(
      { error: message },
      { status: stale ? 409 : validation ? 400 : 500 }
    );
  }
}
