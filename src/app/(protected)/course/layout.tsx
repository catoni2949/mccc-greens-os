import { CoursePlanNav } from "@/components/course-plan-nav";

export default function CourseLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-7xl">
      <CoursePlanNav currentPath="/course" />
      {children}
    </div>
  );
}
