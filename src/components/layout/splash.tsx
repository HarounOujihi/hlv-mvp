"use client";

import { useTranslations } from "use-intl";
import { Logo } from "./logo";

export function Splash() {
  const t = useTranslations("auth");
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-hero text-white">
      <Logo className="size-16 animate-pop" />
      <div className="h-1 w-32 overflow-hidden rounded-full bg-white/15">
        <div className="h-full w-1/3 animate-loader rounded-full bg-white/80" />
      </div>
      <p className="text-sm text-white/70">{t("preparing")}</p>
    </div>
  );
}
