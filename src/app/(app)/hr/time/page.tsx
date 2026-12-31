"use client";

import { Suspense } from "react";
import { TimePage } from "@/features/hr/time/time-page";

export default function Page() {
  return (
    <Suspense>
      <TimePage />
    </Suspense>
  );
}
