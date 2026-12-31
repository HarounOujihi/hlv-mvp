"use client";

import { Suspense } from "react";
import { NewsComposePage } from "@/features/news/compose";

export default function Page() {
  return (
    <Suspense>
      <NewsComposePage />
    </Suspense>
  );
}
