import { Suspense } from "react";
import CommitteeLifecyclePage from "./lifecycle-client";

export default function Page() {
  return (
    <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
      <CommitteeLifecyclePage />
    </Suspense>
  );
}
