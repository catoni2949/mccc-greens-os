import { redirect } from "next/navigation";

export default function LegacyTranscriptIntakePage() {
  redirect("/meetings/import");
}
