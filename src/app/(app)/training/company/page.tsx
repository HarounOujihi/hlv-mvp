"use client";

import { Suspense } from "react";
import { CompanyPage } from "@/features/training/b2b/companies-page";

export default function Page() {
  return (
    <Suspense>
      <CompanyPage />
    </Suspense>
  );
}
