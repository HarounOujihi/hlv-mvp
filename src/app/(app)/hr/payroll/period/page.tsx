"use client";

import { Suspense } from "react";
import { PayrollPeriodPage } from "@/features/hr/payroll/period";

export default function Page() {
  return (
    <Suspense>
      <PayrollPeriodPage />
    </Suspense>
  );
}
