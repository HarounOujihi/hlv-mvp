"use client";

import { Suspense } from "react";
import { LeavePage } from "@/features/hr/leave/leave-page";

export default function Page() {
  return (
    <Suspense>
      <LeavePage />
    </Suspense>
  );
}
