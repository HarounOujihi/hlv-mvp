"use client";

import { Suspense } from "react";
import { CourseEditorPage } from "@/features/training/catalog/course-editor";

export default function Page() {
  return (
    <Suspense>
      <CourseEditorPage />
    </Suspense>
  );
}
