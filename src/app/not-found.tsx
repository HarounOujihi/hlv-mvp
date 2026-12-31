"use client";

import { Compass } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "use-intl";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const t = useTranslations();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-sand-100 px-6 text-center">
      <Logo className="mb-6 size-12" />
      <div className="mb-4 flex size-16 items-center justify-center rounded-3xl bg-brand-50 text-brand-600">
        <Compass className="size-8" />
      </div>
      <h1 className="text-xl font-bold text-ink-900">{t("common.states.notFoundTitle")}</h1>
      <p className="mt-2 max-w-sm text-sm text-ink-500">{t("common.states.notFoundBody")}</p>
      <Button asChild className="mt-6">
        <Link href="/home/">{t("nav.home")}</Link>
      </Button>
    </div>
  );
}
