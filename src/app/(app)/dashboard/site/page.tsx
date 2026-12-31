"use client";

import { Suspense } from "react";
import { SiteDashboard } from "@/features/steering/site-dashboard";

export default function SiteDashboardPage() {
  return (
    <Suspense>
      <SiteDashboard />
    </Suspense>
  );
}
