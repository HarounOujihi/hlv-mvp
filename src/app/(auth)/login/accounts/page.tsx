"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "use-intl";
import { Wordmark } from "@/components/layout/logo";
import { LanguagePills } from "@/components/layout/user-menu";
import { login, useCurrentUser } from "@/data/auth";
import { TEST_PASSWORD, type TestAccount } from "@/data/seed";
import { TestAccountsPanel } from "@/features/auth/test-accounts-panel";

/** Demo-only directory of the 17 test accounts (plans/04 §1a); tapping one signs in. */
export default function TestAccountsPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const current = useCurrentUser();
  const [error, setError] = useState<"invalid" | "disabled" | null>(null);

  useEffect(() => {
    if (current?.active) router.replace("/home/");
  }, [current, router]);

  const use = (acc: TestAccount) => {
    const res = login(acc.email, TEST_PASSWORD);
    if (res.ok) router.replace("/home/");
    else setError(res.error);
  };

  return (
    <div className="min-h-dvh bg-sand-100">
      <header className="sticky top-0 z-10 border-b border-ink-200/60 bg-white/85 pt-safe backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <Link href="/login/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-brand-700">
            <ArrowLeft className="size-4 rtl:-scale-x-100" />
            {t("backToLogin")}
          </Link>
          <Wordmark className="hidden sm:flex" />
          <LanguagePills />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-12 pt-6">
        {error && (
          <div role="alert" className="mb-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-medium text-amber-800">
            {t(error)}
          </div>
        )}
        <TestAccountsPanel onUse={use} />
      </main>
    </div>
  );
}
