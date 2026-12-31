"use client";

import { ArrowRight, CalendarCheck2, Eye, EyeOff, FlaskConical, GraduationCap, LockKeyhole, Mail, MapPinned } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "use-intl";
import { Wordmark } from "@/components/layout/logo";
import { LanguagePills } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { login, useCurrentUser } from "@/data/auth";
import { cn } from "@/lib/utils";

export default function LoginPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const current = useCurrentUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<"invalid" | "disabled" | null>(null);

  useEffect(() => {
    if (current?.active) router.replace("/home/");
  }, [current, router]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const res = login(email, password);
    if (res.ok) router.replace("/home/");
    else setError(res.error);
  };

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Hero */}
      <section className="relative overflow-hidden bg-hero px-5 pb-24 pt-safe text-white lg:flex lg:min-h-dvh lg:flex-col lg:px-12 lg:pb-12">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
        <div className="relative flex items-center justify-between pt-5 lg:pt-10">
          <Wordmark light />
          <LanguagePills tone="dark" />
        </div>
        <div className="relative mt-10 max-w-lg lg:mt-auto">
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">{t("welcomeTitle")}</h1>
          <p className="mt-4 text-base text-white/75 lg:text-lg">{t("welcomeBody")}</p>
          <ul className="mt-8 hidden flex-col gap-3 lg:flex">
            {[
              { icon: MapPinned, text: t("heroPoints.sites") },
              { icon: GraduationCap, text: t("heroPoints.training") },
              { icon: CalendarCheck2, text: t("heroPoints.hr") },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-white/85">
                <span className="flex size-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                  <Icon className="size-[18px]" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <HeroCards />
      </section>

      {/* Form + test accounts */}
      <section className="relative -mt-16 px-4 pb-10 lg:mt-0 lg:flex lg:flex-col lg:justify-center lg:px-12 lg:py-10">
        <div className="mx-auto w-full max-w-xl">
          <form onSubmit={submit} className="rounded-3xl bg-white p-6 shadow-float ring-1 ring-ink-100 animate-slide-up sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                <LockKeyhole className="size-5" />
              </span>
              <div>
                <h2 className="text-xl font-bold text-ink-900">{t("signIn")}</h2>
                <p className="text-sm text-ink-500">{t("signInSubtitle")}</p>
              </div>
            </div>
            <div className="flex flex-col gap-4">
              <Field label={t("email")} htmlFor="email">
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
                  <Input id="email" type="email" dir="ltr" autoComplete="username" inputMode="email" required value={email} placeholder={t("emailPlaceholder")} onChange={(e) => { setEmail(e.target.value); setError(null); }} className="ps-9" aria-invalid={!!error} />
                </div>
              </Field>
              <Field label={t("password")} htmlFor="password">
                <div className="relative">
                  <Input id="password" type={show ? "text" : "password"} dir="ltr" autoComplete="current-password" required value={password} onChange={(e) => { setPassword(e.target.value); setError(null); }} className="pe-11" aria-invalid={!!error} />
                  <button type="button" onClick={() => setShow((s) => !s)} className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-ink-400 hover:text-ink-700" aria-label={show ? t("hidePassword") : t("showPassword")}>
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
              {error && (
                <div role="alert" className={cn("rounded-xl px-3.5 py-2.5 text-sm font-medium animate-fade-in", error === "disabled" ? "bg-amber-50 text-amber-800" : "bg-rose-50 text-rose-700")}>
                  {t(error)}
                </div>
              )}
              <Button type="submit" size="lg" block>
                {t("submit")}
                <ArrowRight className="rtl:-scale-x-100" />
              </Button>
            </div>
          </form>

          <p className="mt-4 text-center">
            <Link href="/login/accounts/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 underline-offset-4 hover:text-brand-700 hover:underline">
              <FlaskConical className="size-4" />
              {t("viewTestAccounts")}
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}

function HeroCards() {
  return (
    <div className="pointer-events-none relative mt-10 hidden gap-3 lg:grid lg:grid-cols-3" aria-hidden>
      {[
        { k: "87%", d: "▲ 4 pts", c: "bg-white/10" },
        { k: "42", d: "sessions", c: "bg-white/15" },
        { k: "4.3/5", d: "★★★★☆", c: "bg-white/10" },
      ].map((card, i) => (
        <div key={i} className={cn("rounded-2xl p-4 ring-1 ring-white/15 backdrop-blur", card.c)} style={{ transform: `translateY(${i % 2 ? -10 : 0}px)` }}>
          <div className="text-2xl font-bold">{card.k}</div>
          <div className="text-xs text-white/60">{card.d}</div>
        </div>
      ))}
    </div>
  );
}

