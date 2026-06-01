import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isBackfillAdminUser } from "@/lib/admin-access";
import { cleanupDemoMeetingContent } from "@/lib/setup/cleanup-demo-content";
import { DEMO_MEETING_SIGNATURES } from "@/lib/setup/demo-content";

export async function POST() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, email")
    .eq("id", user.id)
    .single();
  if (!isBackfillAdminUser(profile, user.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const result = await cleanupDemoMeetingContent(supabase);
    return NextResponse.json({
      ok: true,
      ...result,
      signatures: DEMO_MEETING_SIGNATURES,
      message:
        result.deleted.meetings === 0
          ? "No demo meetings matched; nothing removed."
          : `Removed ${result.deleted.meetings} demo meeting(s) and related records.`,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Cleanup failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
