import { PageHeader } from "@/components/page-header";
import { StrategicPlanImportReviewClient } from "@/components/strategic-plan/strategic-plan-import-review-client";

export default function StrategicPlanImportReviewPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Review Strategic Plan Recommendations" />
      <StrategicPlanImportReviewClient />
    </div>
  );
}
