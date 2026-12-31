"use client";

import { Suspense } from "react";
import { SessionPage } from "@/features/training/sessions/session-page";

export default function Page() {
  return (
    <Suspense>
      <SessionPage />
    </Suspense>
  );
}
