"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Splash } from "@/components/layout/splash";
import { useCurrentUser } from "@/data/auth";

export default function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const router = useRouter();
  const signedIn = !!user && user.active;
  useEffect(() => {
    if (!signedIn) router.replace("/login/");
  }, [signedIn, router]);
  if (!signedIn) return <Splash />;
  return <AppShell>{children}</AppShell>;
}
