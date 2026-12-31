"use client";

import { Suspense } from "react";
import { NewsDetailPage } from "@/features/news/detail";

export default function Page() {
  return (
    <Suspense>
      <NewsDetailPage />
    </Suspense>
  );
}
