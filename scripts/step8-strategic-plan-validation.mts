import fs from "node:fs";
import postgres from "postgres";
import {
  extractStrategicPlanPdfText,
  strategicPlanSourceHash,
} from "../src/lib/import/strategic-plan/strategic-plan-pdf-text.ts";
import {
  prepareIncludedRecommendations,
  strategicPlanRecommendationContentHash,
} from "../src/lib/import/strategic-plan/strategic-plan-content-hash.ts";
import {
  sourceExcerptGrounding,
  type StrategicPlanReviewRow,
} from "../src/lib/import/strategic-plan/strategic-plan-import-schema.ts";
import { extractStrategicPlanRecommendations } from "../src/lib/import/strategic-plan/strategic-plan-import-openai.ts";

const DEFAULT_PDF =
  "/Users/tclserver/Library/CloudStorage/Dropbox-TCLPartners/Ryan Caton/Green committee/Strategic committee notes holes 1-4[99][44].pdf";

function holeSections(text: string): Map<number, string> {
  const sections = new Map<number, string>();
  const matches = [...text.matchAll(/Hole\s+(\d{1,2})\b/gi)];
  for (let i = 0; i < matches.length; i++) {
    const hole = Number(matches[i][1]);
    const start = matches[i].index ?? 0;
    const end = matches[i + 1]?.index ?? text.length;
    if (hole >= 1 && hole <= 18) sections.set(hole, text.slice(start, end));
  }
  return sections;
}

function countBullets(section: string): number {
  return (section.match(/•/g) ?? []).length;
}

function analyzeSource(text: string) {
  const sections = holeSections(text);
  const byHole = [...sections.entries()]
    .sort(([a], [b]) => a - b)
    .map(([hole, section]) => ({
      hole,
      bulletCount: countBullets(section),
      charCount: section.length,
    }));
  return { byHole, holesPresent: byHole.map((h) => h.hole) };
}

function summarizeRecommendations(rows: StrategicPlanReviewRow[]) {
  const byHole = new Map<number, number>();
  for (const row of rows) {
    byHole.set(row.hole_number, (byHole.get(row.hole_number) ?? 0) + 1);
  }
  const duplicateWarnings: string[] = [];
  try {
    prepareIncludedRecommendations(rows);
  } catch (error) {
    duplicateWarnings.push(
      error instanceof Error ? error.message : "duplicate content detected"
    );
  }
  return {
    total: rows.length,
    byHole: Object.fromEntries([...byHole.entries()].sort(([a], [b]) => a - b)),
    nullRationale: rows.filter((r) => !r.rationale).length,
    questionableGrounding: rows.filter((r) => r.grounding === "questionable")
      .length,
    duplicateWarnings,
    holesWithZero: Array.from({ length: 18 }, (_, i) => i + 1).filter(
      (hole) => !byHole.has(hole)
    ),
  };
}

async function ensureValidationDocument(
  sql: postgres.Sql,
  input: {
    title: string;
    sourceFilename: string;
    sourceHash: string;
    sourceText: string;
  }
): Promise<string> {
  const existing = await sql<{ id: string }[]>`
    SELECT id FROM strategic_plan_documents
    WHERE source_hash = ${input.sourceHash}
    LIMIT 1
  `;
  if (existing[0]) return existing[0].id;

  const documentId = crypto.randomUUID();
  await sql`
    INSERT INTO strategic_plan_documents (
      id,
      title,
      version_label,
      document_status,
      import_review_stage,
      source_filename,
      source_hash,
      source_text,
      source_text_char_count,
      notes
    ) VALUES (
      ${documentId},
      ${input.title},
      ${"Step 8 validation"},
      ${"draft"},
      ${"text_extracted"},
      ${input.sourceFilename},
      ${input.sourceHash},
      ${input.sourceText},
      ${input.sourceText.length},
      ${"Created by step8 validation script; storage upload skipped in script mode."}
    )
  `;
  return documentId;
}

async function main() {
  const pdfPath = process.argv[2] ?? DEFAULT_PDF;
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`PDF not found: ${pdfPath}`);
  }
  const bytes = new Uint8Array(fs.readFileSync(pdfPath));
  const sourceFilename = pdfPath.split("/").pop() ?? "strategic-plan.pdf";
  const sourceHash = strategicPlanSourceHash(bytes);
  const { text, totalPages } = await extractStrategicPlanPdfText(bytes);
  const sourceAnalysis = analyzeSource(text);

  const url = process.env.SUPABASE_DB_URL?.trim();
  if (!url) throw new Error("SUPABASE_DB_URL is required for validation ingest.");

  const sql = postgres(url, { max: 1, ssl: "require" });
  let documentId = "";
  try {
    documentId = await ensureValidationDocument(sql, {
      title: "Mill Creek Country Club Strategic Plan (validation)",
      sourceFilename,
      sourceHash,
      sourceText: text,
    });
    await sql`
      UPDATE strategic_plan_documents
      SET import_review_stage = 'text_extracted',
          document_status = 'draft',
          active_import_batch_id = NULL
      WHERE id = ${documentId}
    `;
  } finally {
    await sql.end({ timeout: 5 });
  }

  let recommendations: StrategicPlanReviewRow[] = [];
  let extractionError: string | null = null;
  if (process.env.OPENAI_API_KEY?.trim()) {
    try {
      recommendations = await extractStrategicPlanRecommendations(text);
      const importBatchId = crypto.randomUUID();
      const sql2 = postgres(url, { max: 1, ssl: "require" });
      try {
        await sql2`
          UPDATE strategic_plan_documents
          SET document_status = 'under_review',
              import_review_stage = 'in_review',
              active_import_batch_id = ${importBatchId}
          WHERE id = ${documentId}
        `;
      } finally {
        await sql2.end({ timeout: 5 });
      }
    } catch (error) {
      extractionError =
        error instanceof Error ? error.message : "structured extraction failed";
    }
  } else {
    extractionError = "OPENAI_API_KEY is not configured locally.";
  }

  const summary = recommendations.length
    ? summarizeRecommendations(recommendations)
    : null;

  console.log(
    JSON.stringify(
      {
        pdfPath,
        documentId,
        totalPages,
        extractedCharacterCount: text.length,
        sourceHash,
        sourceAnalysis,
        structuredExtraction: summary,
        extractionError,
        importFinalized: false,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
