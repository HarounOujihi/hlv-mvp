"use client";

import { Suspense } from "react";
import { LeaveDetailPage } from "@/features/hr/leave/detail";

export default function Page() {
  return (
    <Suspense>
      <LeaveDetailPage />
    </Suspense>
  );
}
