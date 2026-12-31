"use client";

import { Suspense } from "react";
import { EmployeeDetailPage } from "@/features/hr/employees/detail";

export default function Page() {
  return (
    <Suspense>
      <EmployeeDetailPage />
    </Suspense>
  );
}
