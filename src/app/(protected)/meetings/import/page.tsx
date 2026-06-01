import { PageHeader } from "@/components/page-header";
import { TranscriptImportForm } from "@/components/import/transcript-import-form";

export default function MeetingImportPage() {
  return (
    <div>
      <PageHeader title="Import Transcript" />
      <p className="-mt-4 mb-6 max-w-2xl text-base text-slate-500">
        Upload transcript, email, or meeting notes for extraction and review.
      </p>
      <TranscriptImportForm />
    </div>
  );
}
