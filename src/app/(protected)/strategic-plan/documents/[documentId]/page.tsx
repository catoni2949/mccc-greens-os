import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { CoursePlanNav } from "@/components/course-plan-nav";
import type {
  StrategicPlanDocument,
  StrategicPlanRecommendation,
} from "@/lib/database.types";

const AREA_LABELS: Record<string, string> = {
  tee_complex: "Tee complex",
  fairway_complex: "Fairway complex",
  green_complex: "Green complex",
  tree_management: "Tree management",
  cart_path: "Cart path",
  rough_area: "Rough area",
  general: "General",
};

export default async function StrategicPlanDocumentPage({
  params,
}: {
  params: { documentId: string };
}) {
  const supabase = createClient();
  const [{ data: rawDocument, error }, { data: rawRecommendations }] =
    await Promise.all([
      supabase
        .from("strategic_plan_documents")
        .select("*")
        .eq("id", params.documentId)
        .single(),
      supabase
        .from("strategic_plan_recommendations")
        .select("*")
        .eq("strategic_plan_document_id", params.documentId)
        .order("source_order"),
    ]);
  if (error || !rawDocument) notFound();
  const document = rawDocument as StrategicPlanDocument;
  const recommendations =
    (rawRecommendations ?? []) as StrategicPlanRecommendation[];
  const byHole = new Map<number, StrategicPlanRecommendation[]>();
  for (const recommendation of recommendations) {
    const rows = byHole.get(recommendation.hole_number) ?? [];
    rows.push(recommendation);
    byHole.set(recommendation.hole_number, rows);
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={document.title}
        secondaryAction={{
          label: "All documents",
          href: "/strategic-plan/documents",
        }}
      />
      <CoursePlanNav currentPath="/strategic-plan/documents" />
      <div className="mb-6 grid gap-3 rounded-2xl bg-white p-5 text-sm shadow-sm ring-1 ring-slate-200/80 sm:grid-cols-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">
            Review status
          </p>
          <p className="mt-1 font-medium">
            {document.import_review_stage.replaceAll("_", " ")}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">
            Document status
          </p>
          <p className="mt-1 font-medium">
            {document.document_status.replaceAll("_", " ")}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">
            Recommendations
          </p>
          <p className="mt-1 font-medium">{recommendations.length}</p>
        </div>
      </div>
      {recommendations.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-sm text-slate-600 shadow-sm">
          No finalized recommendations are available for this document.
        </div>
      ) : (
        <div className="space-y-6">
          {Array.from(byHole.entries())
            .sort(([a], [b]) => a - b)
            .map(([hole, rows]) => (
              <section key={hole}>
                <h2 className="mb-3 text-lg font-semibold text-slate-900">
                  Hole {hole}
                </h2>
                <div className="space-y-3">
                  {rows.map((row) => (
                    <article
                      key={row.id}
                      className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80"
                    >
                      <p className="text-xs font-medium uppercase tracking-wide text-green-700">
                        {AREA_LABELS[row.area] ?? row.area}
                      </p>
                      <p className="mt-2 text-slate-900">
                        {row.recommendation_text}
                      </p>
                      {row.rationale ? (
                        <p className="mt-2 text-sm text-slate-600">
                          <strong>Rationale:</strong> {row.rationale}
                        </p>
                      ) : null}
                      {row.source_excerpt ? (
                        <blockquote className="mt-3 border-l-2 border-slate-200 pl-3 text-sm italic text-slate-500">
                          {row.source_excerpt}
                        </blockquote>
                      ) : null}
                    </article>
                  ))}
                </div>
              </section>
            ))}
        </div>
      )}
    </div>
  );
}
