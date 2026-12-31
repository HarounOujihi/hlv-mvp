"use client";

import { Suspense } from "react";
import { LearnCheckinPage } from "@/features/lms/learn/checkin";

export default function Page() {
  return (
    <Suspense>
      <LearnCheckinPage />
    </Suspense>
  );
}
