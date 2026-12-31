"use client";

import { Suspense } from "react";
import { CoursePage } from "@/features/training/catalog/course-page";

export default function Page() {
  return (
    <Suspense>
      <CoursePage />
    </Suspense>
  );
}
