"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { STRATEGIC_PLAN_REVIEW_SESSION_KEY } from "@/lib/import/strategic-plan/strategic-plan-import-schema";

export function StrategicPlanImportForm() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [existingDocumentId, setExistingDocumentId] = useState<string | null>(
    null
  );
  const [metadata, setMetadata] = useState({
    title: "",
    version_label: "",
    plan_year: "",
    prepared_by: "",
    superintendent_name: "",
    notes: "",
  });

  async function startImport() {
    if (!file || !metadata.title.trim()) {
      toast.error("Title and PDF are required.");
      return;
    }
    setLoading(true);
    setExistingDocumentId(null);
    try {
      const form = new FormData();
      form.set("file", file);
      Object.entries(metadata).forEach(([key, value]) => form.set(key, value));
      const ingestResponse = await fetch("/api/import/strategic-plan/ingest", {
        method: "POST",
        body: form,
      });
      const ingest = await ingestResponse.json();
      if (!ingestResponse.ok) {
        if (ingestResponse.status === 409 && ingest.existingDocumentId) {
          setExistingDocumentId(ingest.existingDocumentId);
        }
        toast.error(ingest.error ?? "PDF ingest failed.");
        return;
      }

      const extractionResponse = await fetch(
        "/api/import/strategic-plan/structure-extract",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documentId: ingest.documentId }),
        }
      );
      const session = await extractionResponse.json();
      if (!extractionResponse.ok) {
        toast.error(session.error ?? "Recommendation extraction failed.");
        router.push(`/strategic-plan/documents/${ingest.documentId}`);
        return;
      }
      sessionStorage.setItem(
        STRATEGIC_PLAN_REVIEW_SESSION_KEY,
        JSON.stringify(session)
      );
      router.push("/strategic-plan/documents/import/review");
    } catch {
      toast.error("Import request failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {existingDocumentId ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
          This PDF already exists.{" "}
          <Link
            href={`/strategic-plan/documents/${existingDocumentId}`}
            className="font-medium text-green-700"
          >
            Open existing document
          </Link>
        </div>
      ) : null}
      <div className="grid gap-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/80 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="plan-title">Document title</Label>
          <Input
            id="plan-title"
            className="mt-2"
            value={metadata.title}
            onChange={(event) =>
              setMetadata({ ...metadata, title: event.target.value })
            }
          />
        </div>
        <div>
          <Label htmlFor="plan-version">Version label</Label>
          <Input
            id="plan-version"
            className="mt-2"
            value={metadata.version_label}
            onChange={(event) =>
              setMetadata({ ...metadata, version_label: event.target.value })
            }
          />
        </div>
        <div>
          <Label htmlFor="plan-year">Plan year</Label>
          <Input
            id="plan-year"
            type="number"
            min={1900}
            max={2200}
            className="mt-2"
            value={metadata.plan_year}
            onChange={(event) =>
              setMetadata({ ...metadata, plan_year: event.target.value })
            }
          />
        </div>
        <div>
          <Label htmlFor="prepared-by">Prepared by</Label>
          <Input
            id="prepared-by"
            className="mt-2"
            value={metadata.prepared_by}
            onChange={(event) =>
              setMetadata({ ...metadata, prepared_by: event.target.value })
            }
          />
        </div>
        <div>
          <Label htmlFor="superintendent">Superintendent</Label>
          <Input
            id="superintendent"
            className="mt-2"
            value={metadata.superintendent_name}
            onChange={(event) =>
              setMetadata({
                ...metadata,
                superintendent_name: event.target.value,
              })
            }
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="plan-notes">Notes</Label>
          <Textarea
            id="plan-notes"
            className="mt-2"
            value={metadata.notes}
            onChange={(event) =>
              setMetadata({ ...metadata, notes: event.target.value })
            }
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="plan-pdf">Strategic Plan PDF</Label>
          <Input
            id="plan-pdf"
            type="file"
            accept=".pdf,application/pdf"
            className="mt-2"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <p className="mt-2 text-xs text-slate-500">
            Maximum 25 MB. Text-based PDFs only; scanned documents require OCR.
          </p>
        </div>
      </div>
      <Button
        onClick={startImport}
        disabled={loading}
        className="bg-green-700 text-white hover:bg-green-800"
      >
        {loading ? "Uploading and extracting…" : "Extract for review"}
      </Button>
    </div>
  );
}
