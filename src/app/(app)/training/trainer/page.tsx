"use client";

import { Suspense } from "react";
import { TrainerPage } from "@/features/training/trainers/trainer-page";

export default function Page() {
  return (
    <Suspense>
      <TrainerPage />
    </Suspense>
  );
}
