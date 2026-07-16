import { createHash } from "node:crypto";
import { extractText, getDocumentProxy } from "unpdf";

export const STRATEGIC_PLAN_MAX_PDF_BYTES = 25 * 1024 * 1024;
export const STRATEGIC_PLAN_MAX_TEXT_CHARS = 500_000;

export class StrategicPlanPdfValidationError extends Error {}

export function strategicPlanSourceHash(bytes: Uint8Array): string {
  return createHash("sha256").update(Buffer.from(bytes)).digest("hex");
}

export function normalizeStrategicPlanExtractedText(rawText: string): string {
  const text = rawText
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
  if (!text) {
    throw new StrategicPlanPdfValidationError(
      "No text could be extracted from this PDF. Scanned PDFs require OCR before import."
    );
  }
  if (text.length > STRATEGIC_PLAN_MAX_TEXT_CHARS) {
    throw new StrategicPlanPdfValidationError(
      `Extracted text exceeds the ${STRATEGIC_PLAN_MAX_TEXT_CHARS.toLocaleString()} character limit.`
    );
  }
  return text;
}

export async function extractStrategicPlanPdfText(
  bytes: Uint8Array
): Promise<{ text: string; totalPages: number }> {
  const pdfBytes = bytes.slice();
  if (pdfBytes.byteLength < 5 || new TextDecoder().decode(pdfBytes.slice(0, 5)) !== "%PDF-") {
    throw new StrategicPlanPdfValidationError(
      "The uploaded file is not a valid PDF."
    );
  }
  let result: Awaited<ReturnType<typeof extractText>>;
  try {
    const pdf = await getDocumentProxy(pdfBytes);
    result = await extractText(pdf, { mergePages: true });
  } catch {
    throw new StrategicPlanPdfValidationError(
      "The PDF could not be parsed. It may be malformed or encrypted."
    );
  }
  const text = normalizeStrategicPlanExtractedText(
    Array.isArray(result.text) ? result.text.join("\n\n") : result.text
  );
  return { text, totalPages: result.totalPages };
}
