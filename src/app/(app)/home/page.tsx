"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useTranslations } from "use-intl";
import { useActiveRole } from "@/data/auth";
import { landingFor } from "@/features/nav/routes";

/** Role landing: sends each account to the home of its active role. */
export default function HomePage() {
  const role = useActiveRole();
  const router = useRouter();
  const t = useTranslations("auth");
  useEffect(() => {
    router.replace(landingFor(role));
  }, [role, router]);
  return <p className="py-20 text-center text-sm text-ink-400">{t("redirecting")}</p>;
}
