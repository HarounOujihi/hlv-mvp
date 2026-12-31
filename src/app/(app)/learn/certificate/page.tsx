"use client";

import { Suspense } from "react";
import { LearnCertificatePage } from "@/features/lms/learn/certificate";

export default function Page() {
  return (
    <Suspense>
      <LearnCertificatePage />
    </Suspense>
  );
}
