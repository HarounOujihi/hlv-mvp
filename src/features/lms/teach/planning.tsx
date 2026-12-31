"use client";

import { useMemo } from "react";
import { useTranslations } from "use-intl";
import { PageHeader } from "@/components/common/page";
import { useDB } from "@/data/store";
import { useL } from "@/lib/i18n";
import { Agenda, type AgendaItem } from "../agenda";
import { useMySlots } from "../hooks";
import { slotContext } from "../logic";

export function TeachPlanningPage() {
  const t = useTranslations("lms.teach.planning");
  const db = useDB();
  const l = useL();
  const slots = useMySlots();
  const items = useMemo<AgendaItem[]>(
    () =>
      slots.map((s) => {
        const { course, session, room } = slotContext(db, s);
        return {
          id: s.id,
          date: s.date,
          start: s.start,
          end: s.end,
          status: s.status,
          title: course ? l(course.title) : (session?.code ?? "—"),
          subtitle: [session?.code, room ? l(room.name) : null, db.sites[s.siteId] ? l(db.sites[s.siteId]?.name) : null].filter(Boolean).join(" · "),
          color: (course && db.categories[course.categoryId]?.color) ?? "#0f7b7b",
          href: `/teach/slot/?id=${s.id}`,
        };
      }),
    [slots, db, l],
  );
  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <Agenda items={items} />
    </div>
  );
}
