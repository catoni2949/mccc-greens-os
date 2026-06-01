import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { MeetingTranscriptIntakeClient } from "@/components/meetings/meeting-transcript-intake-client";
import { formatDate } from "@/lib/format";
import type { Meeting } from "@/lib/database.types";

export default async function MeetingIntakePage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("meetings")
    .select("*")
    .eq("id", params.id)
    .single();

  if (error || !data) notFound();

  const meeting = data as Meeting;

  return (
    <div>
      <PageHeader title="Import Transcript" />
      <p className="-mt-4 mb-2 max-w-2xl text-base text-slate-500">
        Upload transcript, email, or meeting notes for extraction and review.
      </p>
      <p className="mb-6 text-sm text-slate-500">
        {meeting.title} · {formatDate(meeting.meeting_date)} — save raw transcript
        to this meeting below, or use the full import flow from Meetings.
      </p>
      <MeetingTranscriptIntakeClient meeting={meeting} />
    </div>
  );
}
