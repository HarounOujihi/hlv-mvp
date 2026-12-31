"use client";

import { Suspense } from "react";
import { LearnLessonPage } from "@/features/lms/learn/lesson";

export default function Page() {
  return (
    <Suspense>
      <LearnLessonPage />
    </Suspense>
  );
}
