import { Suspense } from "react";
import { StaffWorkspace } from "@/components/staff-workspace";
export const metadata = { title: "Shop workspace" };
export default function StaffPage() {
  return (
    <Suspense
      fallback={<div className="loading-state">Loading workspace…</div>}
    >
      <StaffWorkspace />
    </Suspense>
  );
}
