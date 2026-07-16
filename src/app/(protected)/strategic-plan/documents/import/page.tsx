import { PageHeader } from "@/components/page-header";
import { CoursePlanNav } from "@/components/course-plan-nav";
import { StrategicPlanImportForm } from "@/components/strategic-plan/strategic-plan-import-form";

export default function StrategicPlanDocumentImportPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Import Strategic Plan" />
      <CoursePlanNav currentPath="/strategic-plan/documents" />
      <StrategicPlanImportForm />
    </div>
  );
}
