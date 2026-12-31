"use client";

import { Suspense } from "react";
import { NewSessionPage } from "@/features/training/sessions/new-session";

export default function Page() {
  return (
    <Suspense>
      <NewSessionPage />
    </Suspense>
  );
}
