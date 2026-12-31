"use client";

import { Suspense } from "react";
import { RequestPage } from "@/features/training/b2b/request-page";

export default function Page() {
  return (
    <Suspense>
      <RequestPage />
    </Suspense>
  );
}
