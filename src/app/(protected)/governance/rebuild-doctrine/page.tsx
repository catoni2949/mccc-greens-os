import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { RebuildDoctrineClient } from "@/components/governance/rebuild-doctrine-client";

export default async function RebuildDoctrinePage() {
  const supabase = createClient();
  const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());

  const { data: runs } = await supabase
    .from("doctrine_synthesis_runs")
    .select("started_at, status, sections_updated, errors")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const lastRun = runs ?? null;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Rebuild doctrine" />
      <p className="-mt-4 mb-6 text-sm text-slate-600">
        Full retrospective synthesis across all historical knowledge. Repeatable and safe for
        production — raw meetings are never deleted.
      </p>
      <Link href="/governance" className="text-sm text-green-700 hover:underline">
        ← Knowledge Base
      </Link>
      <div className="mt-6">
        <RebuildDoctrineClient
          openaiConfigured={openaiConfigured}
          lastRun={
            lastRun
              ? {
                  started_at: lastRun.started_at,
                  status: lastRun.status,
                  sections_updated: lastRun.sections_updated,
                  errors: lastRun.errors,
                }
              : null
          }
        />
      </div>
    </div>
  );
}
