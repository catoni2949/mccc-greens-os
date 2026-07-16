import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { extractStrategicPlanRecommendations } from "@/lib/import/strategic-plan/strategic-plan-import-openai";
import type { StrategicPlanReviewSession } from "@/lib/import/strategic-plan/strategic-plan-import-schema";

export const runtime = "nodejs";

const bodySchema = z.object({ documentId: z.string().uuid() });

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!process.env.OPENAI_API_KEY?.trim()) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY is required for Strategic Plan extraction." },
      { status: 503 }
    );
  }
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Invalid documentId." }, { status: 400 });
  }

  const { data: document, error } = await supabase
    .from("strategic_plan_documents")
    .select(
      "id, title, source_filename, source_text, document_status, import_review_stage"
    )
    .eq("id", body.data.documentId)
    .single();
  if (error || !document) {
    return NextResponse.json(
      { error: error?.message ?? "Strategic Plan document not found." },
      { status: error?.code === "PGRST116" ? 404 : 403 }
    );
  }
  if (!document.source_text?.trim()) {
    return NextResponse.json(
      { error: "The document has no extracted source text." },
      { status: 400 }
    );
  }
  if (
    !["text_extracted", "structured_extracted", "in_review"].includes(
      document.import_review_stage
    ) ||
    !["draft", "under_review", "revised"].includes(document.document_status)
  ) {
    return NextResponse.json(
      {
        error: `Document cannot be extracted from ${document.document_status}/${document.import_review_stage}.`,
      },
      { status: 409 }
    );
  }

  try {
    const recommendations = await extractStrategicPlanRecommendations(
      document.source_text
    );
    const importBatchId = crypto.randomUUID();
    const { error: updateError } = await supabase
      .from("strategic_plan_documents")
      .update({
        document_status: "under_review",
        import_review_stage: "in_review",
        active_import_batch_id: importBatchId,
      })
      .eq("id", document.id)
      .eq("import_review_stage", document.import_review_stage);
    if (updateError) throw updateError;

    const session: StrategicPlanReviewSession = {
      documentId: document.id,
      importBatchId,
      documentTitle: document.title,
      sourceFilename: document.source_filename ?? "Strategic Plan.pdf",
      extractedAt: new Date().toISOString(),
      recommendations,
    };
    return NextResponse.json(session);
  } catch (extractionError) {
    return NextResponse.json(
      {
        error:
          extractionError instanceof Error
            ? extractionError.message
            : "Structured extraction failed.",
      },
      { status: 500 }
    );
  }
}
