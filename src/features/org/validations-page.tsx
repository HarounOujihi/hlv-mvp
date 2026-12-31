"use client";

import { CalendarCheck2, ChevronRight, ClipboardCheck, Clock, HandCoins, PartyPopper } from "lucide-react";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { EmptyState, PageHeader, Section } from "@/components/common/page";
import { SiteChip, StatusBadge } from "@/components/common/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useScopedList } from "@/data/scoped";
import { useDB } from "@/data/store";
import { today } from "@/lib/clock";
import { monthOf } from "@/lib/dates";
import { useFmt, useL } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface Item {
  id: string;
  href: string;
  title: ReactNode;
  subtitle: ReactNode;
  siteId: string;
  badge: ReactNode;
  at: string;
}

type Kind = "leave" | "time" | "enrollment" | "payroll";
const META: Record<Kind, { icon: ReactNode; tile: string; all: string }> = {
  leave: { icon: <CalendarCheck2 />, tile: "bg-emerald-50 text-emerald-600", all: "/hr/leave/" },
  time: { icon: <Clock />, tile: "bg-sky-50 text-sky-600", all: "/hr/time/" },
  enrollment: { icon: <ClipboardCheck />, tile: "bg-violet-50 text-violet-600", all: "/training/sessions/" },
  payroll: { icon: <HandCoins />, tile: "bg-amber-50 text-amber-700", all: "/hr/payroll/" },
};
const LIMIT = 25;

export function ValidationsPage() {
  const t = useTranslations("org.validations");
  const l = useL();
  const f = useFmt();
  const db = useDB();
  const leaveSite = useScopedList("leaveRequests", "leave.approve.site");
  const leaveHr = useScopedList("leaveRequests", "leave.approve.hr");
  const times = useScopedList("timeEntries", "time.correct.approve");
  const enrollments = useScopedList("enrollments", "enrollment.manage");
  const periodsSite = useScopedList("payrollPeriods", "payroll.check_site");
  const periodsHr = useScopedList("payrollPeriods", "payroll.validate_hr");

  const groups = useMemo(() => {
    const empName = (id: string) => {
      const e = db.employees[id];
      return e ? `${e.firstName} ${e.lastName}` : id;
    };
    const currentMonth = monthOf(today());
    const leave: Item[] = [
      ...leaveSite.filter((r) => r.status === "submitted"),
      ...leaveHr.filter((r) => r.status === "manager_approved"),
    ].map((r) => ({
      id: r.id,
      href: `/hr/leave/view/?id=${r.id}`,
      title: empName(r.employeeId),
      subtitle: t("leaveLine", { type: l(db.leaveTypes[r.typeId]?.label), from: f.dateShort(r.startDate), to: f.dateShort(r.endDate), n: r.days }),
      siteId: r.siteId,
      badge: <StatusBadge group="leaveStatus" value={r.status} />,
      at: r.submittedAt ?? r.startDate,
    }));
    const time: Item[] = times
      .filter((e) => e.corrections.some((c) => c.status === "pending"))
      .map((e) => {
        const c = e.corrections.find((x) => x.status === "pending");
        return {
          id: e.id,
          href: "/hr/time/",
          title: empName(e.employeeId),
          subtitle: t("timeLine", { date: f.date(e.date), field: c?.field ?? "", value: String(c?.after ?? "—") }),
          siteId: e.siteId,
          badge: <StatusBadge group="correctionStatus" value="pending" />,
          at: c?.at ?? e.date,
        };
      });
    const enrollment: Item[] = enrollments
      .filter((e) => e.status === "pending")
      .map((e) => {
        const le = db.learners[e.learnerId];
        const s = db.sessions[e.sessionId];
        return {
          id: e.id,
          href: `/training/session/?id=${e.sessionId}`,
          title: le ? `${le.firstName} ${le.lastName}` : e.learnerId,
          subtitle: t("enrollmentLine", { session: s?.code ?? e.sessionId, course: l(s ? db.courses[s.courseId]?.title : undefined) }),
          siteId: e.siteId,
          badge: <StatusBadge group="enrollmentStatus" value="pending" />,
          at: e.requestedAt,
        };
      });
    const payroll: Item[] = [
      ...periodsSite.filter((p) => p.status === "open" && p.month < currentMonth),
      ...periodsHr.filter((p) => p.status === "site_checked"),
    ].map((p) => ({
      id: p.id,
      href: `/hr/payroll/period/?id=${p.id}`,
      title: f.monthYear(p.month),
      subtitle: t(p.status === "open" ? "payrollCheck" : "payrollValidate"),
      siteId: p.siteId,
      badge: <StatusBadge group="payrollStatus" value={p.status} />,
      at: p.month,
    }));
    const sort = (list: Item[]) => list.sort((a, b) => a.at.localeCompare(b.at));
    return { leave: sort(leave), time: sort(time), enrollment: sort(enrollment), payroll: sort(payroll) } satisfies Record<Kind, Item[]>;
  }, [db, leaveSite, leaveHr, times, enrollments, periodsSite, periodsHr, t, l, f]);

  const kinds = (Object.keys(META) as Kind[]).filter((k) => groups[k].length > 0);
  const total = kinds.reduce((n, k) => n + groups[k].length, 0);

  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle", { n: total })} />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(Object.keys(META) as Kind[]).map((k) => (
          <a key={k} href={`#v-${k}`} className={cn("flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:-translate-y-0.5", groups[k].length === 0 && "opacity-60")}>
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5", META[k].tile)}>{META[k].icon}</span>
            <span className="min-w-0">
              <span className="block text-2xl font-bold tabular text-ink-900">{groups[k].length}</span>
              <span className="block truncate text-xs text-ink-500">{t(`kinds.${k}`)}</span>
            </span>
          </a>
        ))}
      </div>
      {total === 0 ? (
        <EmptyState icon={<PartyPopper />} title={t("emptyTitle")} body={t("emptyBody")} />
      ) : (
        kinds.map((k) => (
          <Section
            key={k}
            title={
              <span id={`v-${k}`} className="flex scroll-mt-20 items-center gap-2">
                {t(`kinds.${k}`)} <Badge tone="warning">{groups[k].length}</Badge>
              </span>
            }
            actions={
              <Button asChild variant="link" size="sm">
                <Link href={META[k].all}>{t("openModule")}</Link>
              </Button>
            }
          >
            <ul className="grid gap-2 lg:grid-cols-2">
              {groups[k].slice(0, LIMIT).map((it) => (
                <li key={it.id}>
                  <Link href={it.href} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink-100 transition hover:ring-brand-200 active:scale-[0.99]">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="truncate font-semibold text-ink-900">{it.title}</span>
                        {it.badge}
                      </div>
                      <div className="mt-0.5 truncate text-sm text-ink-500">{it.subtitle}</div>
                      <div className="mt-2">
                        <SiteChip siteId={it.siteId} />
                      </div>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-ink-300 rtl:-scale-x-100" />
                  </Link>
                </li>
              ))}
            </ul>
            {groups[k].length > LIMIT && <p className="mt-2 text-sm text-ink-500">{t("more", { n: groups[k].length - LIMIT })}</p>}
          </Section>
        ))
      )}
    </div>
  );
}
