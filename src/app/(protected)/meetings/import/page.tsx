import { PageHeader } from "@/components/page-header";
import { TranscriptImportForm } from "@/components/import/transcript-import-form";

export default function MeetingImportPage() {
  return (
    <div>
      <PageHeader title="Import meeting source" />
      <p className="-mt-4 mb-6 max-w-2xl text-base text-slate-500">
        Upload or paste a transcript, email, or notes. Extract real committee
        records—review before anything is saved.
      </p>
      <TranscriptImportForm />
    </div>
  );
}
