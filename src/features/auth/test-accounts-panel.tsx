"use client";

import { Copy, ShieldCheck, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "use-intl";
import { FilterChips, SearchInput } from "@/components/common/controls";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/primitives";
import { TEST_ACCOUNTS, TEST_PASSWORD, type TestAccount } from "@/data/seed";
import { useCollection } from "@/data/store";
import { useEnum, useL } from "@/lib/i18n";
import { cn, matches } from "@/lib/utils";

type Family = TestAccount["family"] | "all";

export function TestAccountsPanel({ onUse }: { onUse: (acc: TestAccount) => void }) {
  const t = useTranslations("auth");
  const tc = useTranslations("common.labels");
  const te = useEnum();
  const l = useL();
  const users = useCollection("users");
  const sites = useCollection("sites");
  const [q, setQ] = useState("");
  const [family, setFamily] = useState<Family>("all");

  const families = useMemo(() => [...new Set(TEST_ACCOUNTS.map((a) => a.family))], []);
  const filtered = TEST_ACCOUNTS.filter(
    (a) => (family === "all" || a.family === family) && matches(q, a.fullName, a.email, ...a.roleAssignments.map((r) => te("role", r.role))),
  );

  const scopeLabel = (acc: TestAccount) => {
    const s = acc.roleAssignments[0]?.scope.sites;
    if (!s || s === "all") return t("scopeAll");
    return s.map((id) => sites[id]?.code ?? id).join(" + ");
  };

  return (
    <div>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-ink-900">
            <ShieldCheck className="size-6 text-brand-600" /> {t("testAccounts")}
          </h1>
          <p className="mt-1 text-sm text-ink-500">{t("testAccountsHint", { password: TEST_PASSWORD })}</p>
        </div>
        <Badge tone="brand" className="shrink-0">
          <Users className="size-3" /> {TEST_ACCOUNTS.length}
        </Badge>
      </div>
      <SearchInput value={q} onChange={setQ} placeholder={t("searchAccounts")} className="mb-3" />
      <FilterChips
        value={family}
        onChange={setFamily}
        className="mb-3"
        options={[
          { value: "all" as Family, label: tc("all"), count: TEST_ACCOUNTS.length },
          ...families.map((f) => ({ value: f as Family, label: te("family", f), count: TEST_ACCOUNTS.filter((a) => a.family === f).length })),
        ]}
      />
      <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((acc) => {
          const user = Object.values(users).find((u) => u.email === acc.email);
          return (
            <li key={acc.code} className="group relative">
              <button
                type="button"
                onClick={() => onUse(acc)}
                className={cn(
                  "flex h-full w-full items-start gap-3 rounded-2xl bg-white p-3.5 text-start shadow-soft ring-1 ring-ink-100 transition hover:-translate-y-0.5 hover:shadow-card hover:ring-brand-200",
                  !acc.active && "opacity-70",
                )}
              >
                <Avatar name={acc.fullName} color={user?.avatarColor} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-ink-900">{acc.fullName}</span>
                    <span className="shrink-0 rounded-md bg-ink-100 px-1.5 text-[10px] font-bold text-ink-500">{acc.code}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs font-medium text-brand-700">
                    {acc.roleAssignments.map((r) => te("role", r.role)).join(" + ")} · {scopeLabel(acc)}
                  </span>
                  <span className="mt-1 line-clamp-2 block text-xs text-ink-500">{l(acc.hint)}</span>
                  <span className="mt-1.5 flex items-center gap-1.5">
                    <span className="truncate text-[11px] text-ink-400" dir="ltr">{acc.email}</span>
                    <span className="shrink-0 rounded bg-ink-50 px-1 text-[10px] font-semibold uppercase text-ink-400">{acc.locale}</span>
                    {!acc.active && <Badge tone="danger">{t("disabledBadge")}</Badge>}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(`${acc.email} / ${TEST_PASSWORD}`);
                  toast.success(t("copyCredentials"));
                }}
                className="absolute end-2 top-2 rounded-lg p-1.5 text-ink-300 opacity-0 transition hover:bg-ink-100 hover:text-ink-600 group-hover:opacity-100 focus:opacity-100"
                aria-label={t("copyCredentials")}
              >
                <Copy className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
