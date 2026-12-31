"use client";

import { Suspense } from "react";
import { TimeImportPage } from "@/features/hr/time/import-page";

export default function Page() {
  return (
    <Suspense>
      <TimeImportPage />
    </Suspense>
  );
}
