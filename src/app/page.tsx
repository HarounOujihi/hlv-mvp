"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Splash } from "@/components/layout/splash";
import { useCurrentUser } from "@/data/auth";

export default function IndexPage() {
  const user = useCurrentUser();
  const router = useRouter();
  useEffect(() => {
    router.replace(user?.active ? "/home/" : "/login/");
  }, [user, router]);
  return <Splash />;
}
