import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { TranscriptImportCompleteClient } from "@/components/import/transcript-import-complete-client";

export default function MeetingImportCompletePage({
  searchParams,
}: {
  searchParams: { meetingId?: string };
}) {
  const meetingId = searchParams.meetingId ?? "";

  return (
    <div>
      <PageHeader title="Import complete" />
      <Suspense fallback={null}>
        <TranscriptImportCompleteClient meetingId={meetingId} />
      </Suspense>
    </div>
  );
}
