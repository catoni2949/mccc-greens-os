import type { SupabaseClient } from "@supabase/supabase-js";
import {
  corpusStats,
  gatherGovernanceCorpus,
} from "@/lib/governance/gather-corpus";
import { INSTITUTIONAL_DOCTRINE_TOPICS } from "@/lib/governance/doctrine-framework";
import {
  runGovernanceSynthesis,
  type SynthesizeResult,
} from "@/lib/governance/synthesize-governance";

export type DoctrineRebuildResult = SynthesizeResult & {
  runId: string | null;
  corpusStats: Record<string, number>;
};

/**
 * Full retrospective synthesis: entire historical corpus → institutional doctrine.
 * Idempotent: overwrites synthesized_body on governance_sections; does not delete meetings.
 */
export async function runFullDoctrineRebuild(
  supabase: SupabaseClient
): Promise<DoctrineRebuildResult> {
  const corpusPreview = await gatherGovernanceCorpus(supabase, { scope: "full" });
  const stats = corpusStats(corpusPreview);

  const { data: runRow, error: runErr } = await supabase
    .from("doctrine_synthesis_runs")
    .insert({
      status: "running",
      scope: "full_rebuild",
      corpus_stats: stats,
    })
    .select("id")
    .single();

  const runId = runErr ? null : runRow?.id ?? null;

  try {
    const slugs = INSTITUTIONAL_DOCTRINE_TOPICS.map((t) => t.slug);
    const result = await runGovernanceSynthesis(supabase, "full", {
      slugs,
      maxSections: slugs.length,
      corpusScope: "full",
      maxDecisions: 80,
    });

    if (runId) {
      await supabase
        .from("doctrine_synthesis_runs")
        .update({
          status: result.errors.length ? "completed" : "completed",
          completed_at: new Date().toISOString(),
          sections_updated: result.sectionsUpdated,
          decisions_updated: result.decisionsUpdated,
          artifacts_updated: result.artifactsUpdated,
          errors: result.errors,
          corpus_stats: stats,
        })
        .eq("id", runId);
    }

    return { ...result, runId, corpusStats: stats };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Doctrine rebuild failed";
    if (runId) {
      await supabase
        .from("doctrine_synthesis_runs")
        .update({
          status: "failed",
          completed_at: new Date().toISOString(),
          errors: [message],
        })
        .eq("id", runId);
    }
    throw e;
  }
}
