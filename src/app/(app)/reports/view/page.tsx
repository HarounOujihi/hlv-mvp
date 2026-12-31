"use client";

import { Suspense } from "react";
import { ReportView } from "@/features/steering/reports";

export default function ReportViewPage() {
  return (
    <Suspense>
      <ReportView />
    </Suspense>
  );
}
