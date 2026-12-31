"use client";

import { Suspense } from "react";
import { LearnerPage } from "@/features/training/learners/learner-page";

export default function Page() {
  return (
    <Suspense>
      <LearnerPage />
    </Suspense>
  );
}
