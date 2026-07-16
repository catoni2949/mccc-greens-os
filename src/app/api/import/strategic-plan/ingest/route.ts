import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MEETING_FILES_BUCKET } from "@/lib/constants";
import {
  publicStorageUrl,
  strategicPlanDocumentStoragePath,
} from "@/lib/storage";
import {
  extractStrategicPlanPdfText,
  strategicPlanSourceHash,
  STRATEGIC_PLAN_MAX_PDF_BYTES,
  StrategicPlanPdfValidationError,
} from "@/lib/import/strategic-plan/strategic-plan-pdf-text";
import { runStrategicPlanIngestOperations } from "@/lib/import/strategic-plan/ingest-cleanup";
import {
  currentUserProfileExists,
  profileSetupRequiredBody,
} from "@/lib/import/strategic-plan/require-current-user-profile";

export const runtime = "nodejs";

const metadataSchema = z.object({
  title: z.string().trim().min(1).max(300),
  version_label: z.string().trim().max(100).nullable(),
  plan_year: z
    .union([z.number().int().min(1900).max(2200), z.null()]),
  prepared_by: z.string().trim().max(300).nullable(),
  superintendent_name: z.string().trim().max(300).nullable(),
  notes: z.string().trim().max(5_000).nullable(),
});

function optionalFormText(form: FormData, key: string): string | null {
  const value = form.get(key);
  if (typeof value !== "string") return null;
  return value.trim() || null;
}

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Fail closed before extraction, storage, or document writes when profile is missing.
  const profileExists = await currentUserProfileExists(supabase, user.id);
  if (!profileExists) {
    return NextResponse.json(profileSetupRequiredBody(), { status: 409 });
  }

  const form = await request.formData().catch(() => null);
  if (!form) {
    return NextResponse.json(
      { error: "Invalid multipart form data." },
      { status: 400 }
    );
  }
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "A PDF file is required." }, { status: 400 });
  }
  if (
    file.size > STRATEGIC_PLAN_MAX_PDF_BYTES ||
    file.size === 0
  ) {
    return NextResponse.json(
      {
        error:
          file.size === 0
            ? "The PDF is empty."
            : "The PDF exceeds the 25 MB upload limit.",
      },
      { status: 400 }
    );
  }
  if (
    file.type !== "application/pdf" &&
    !file.name.toLocaleLowerCase().endsWith(".pdf")
  ) {
    return NextResponse.json(
      { error: "Only PDF files are supported." },
      { status: 400 }
    );
  }

  const yearValue = optionalFormText(form, "plan_year");
  const metadata = metadataSchema.safeParse({
    title: optionalFormText(form, "title"),
    version_label: optionalFormText(form, "version_label"),
    plan_year: yearValue ? Number(yearValue) : null,
    prepared_by: optionalFormText(form, "prepared_by"),
    superintendent_name: optionalFormText(form, "superintendent_name"),
    notes: optionalFormText(form, "notes"),
  });
  if (!metadata.success) {
    return NextResponse.json(
      { error: "Invalid document metadata.", details: metadata.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sourceHash = strategicPlanSourceHash(bytes);
    const { data: existing, error: duplicateError } = await supabase
      .from("strategic_plan_documents")
      .select("id")
      .eq("source_hash", sourceHash)
      .limit(1)
      .maybeSingle();
    if (duplicateError) throw duplicateError;
    if (existing?.id) {
      return NextResponse.json(
        {
          error: "This PDF has already been imported.",
          existingDocumentId: existing.id,
        },
        { status: 409 }
      );
    }

    // Parse and validate before creating any permanent storage or database rows.
    const extracted = await extractStrategicPlanPdfText(bytes);
    const documentId = crypto.randomUUID();
    const storagePath = strategicPlanDocumentStoragePath(documentId, file.name);
    const fileUrl = publicStorageUrl(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      storagePath
    );

    await runStrategicPlanIngestOperations({
      upload: async () => {
        const { error } = await supabase.storage
          .from(MEETING_FILES_BUCKET)
          .upload(storagePath, bytes, {
            contentType: "application/pdf",
            upsert: false,
          });
        if (error) throw error;
      },
      insertFile: async () => {
        const { data, error } = await supabase
          .from("files")
          .insert({
            file_name: file.name,
            file_url: fileUrl,
            file_type: "application/pdf",
            bucket_path: storagePath,
            linked_type: "strategic_plan_document",
            linked_id: documentId,
            uploaded_by: user.id,
          })
          .select("id")
          .single();
        if (error || !data) throw error ?? new Error("File record was not created.");
        return data.id;
      },
      insertDocument: async (fileId) => {
        const { error } = await supabase.from("strategic_plan_documents").insert({
          id: documentId,
          ...metadata.data,
          document_status: "draft",
          import_review_stage: "text_extracted",
          source_file_id: fileId,
          source_filename: file.name,
          source_storage_path: storagePath,
          source_hash: sourceHash,
          source_text: extracted.text,
          source_text_char_count: extracted.text.length,
        });
        if (error) throw error;
      },
      deleteFile: async (fileId) => {
        const { error } = await supabase.from("files").delete().eq("id", fileId);
        if (error) throw error;
      },
      deleteUpload: async () => {
        const { error } = await supabase.storage
          .from(MEETING_FILES_BUCKET)
          .remove([storagePath]);
        if (error) throw error;
      },
    });

    return NextResponse.json(
      {
        documentId,
        sourceHash,
        sourceFilename: file.name,
        textCharacterCount: extracted.text.length,
        totalPages: extracted.totalPages,
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "PDF ingest failed." },
      { status: error instanceof StrategicPlanPdfValidationError ? 400 : 500 }
    );
  }
}
