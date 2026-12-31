"use client";

import { Suspense } from "react";
import { PlanningPage } from "@/features/training/planning/planning-page";

export default function Page() {
  return (
    <Suspense>
      <PlanningPage />
    </Suspense>
  );
}
