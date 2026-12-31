"use client";

import { Suspense } from "react";
import { TeachSlotPage } from "@/features/lms/teach/slot";

export default function Page() {
  return (
    <Suspense>
      <TeachSlotPage />
    </Suspense>
  );
}
