import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { TranscriptImportReviewClient } from "@/components/import/transcript-import-review-client";

export default function MeetingImportReviewPage() {
  return (
    <div>
      <PageHeader title="Import review" />
      <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
        <TranscriptImportReviewClient />
      </Suspense>
    </div>
  );
}
