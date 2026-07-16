import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { CoursePlanNav } from "@/components/course-plan-nav";
import { formatDate } from "@/lib/format";

type DocumentListRow = {
  id: string;
  title: string;
  version_label: string | null;
  document_status: string;
  import_review_stage: string;
  source_filename: string | null;
  updated_at: string;
  strategic_plan_recommendations: { count: number }[];
};

export default async function StrategicPlanDocumentsPage() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("strategic_plan_documents")
    .select(
      "id, title, version_label, document_status, import_review_stage, source_filename, updated_at, strategic_plan_recommendations(count)"
    )
    .order("updated_at", { ascending: false });

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Strategic Plan Documents"
        action={{
          label: "Import PDF",
          href: "/strategic-plan/documents/import",
        }}
      />
      <CoursePlanNav currentPath="/strategic-plan/documents" />
      {error ? (
        <p className="text-red-600">{error.message}</p>
      ) : (data ?? []).length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
          No Strategic Plan documents imported yet.
        </div>
      ) : (
        <div className="space-y-3">
          {((data ?? []) as DocumentListRow[]).map((document) => (
            <Link
              key={document.id}
              href={`/strategic-plan/documents/${document.id}`}
              className="block rounded-2xl bg-white p-5 no-underline shadow-sm ring-1 ring-slate-200/80 transition hover:ring-green-300"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">
                    {document.title}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {document.version_label
                      ? `${document.version_label} · `
                      : ""}
                    {document.source_filename ?? "PDF source"}
                  </p>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <p>{document.import_review_stage.replaceAll("_", " ")}</p>
                  <p className="mt-1">
                    {document.strategic_plan_recommendations?.[0]?.count ?? 0}{" "}
                    recommendations
                  </p>
                  <p className="mt-1">Updated {formatDate(document.updated_at)}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
