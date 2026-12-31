"use client";

import { Suspense } from "react";
import { LearnCoursePage } from "@/features/lms/learn/course";

export default function Page() {
  return (
    <Suspense>
      <LearnCoursePage />
    </Suspense>
  );
}
