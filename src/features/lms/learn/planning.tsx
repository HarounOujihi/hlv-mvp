"use client";

import { useMemo } from "react";
import { useTranslations } from "use-intl";
import { PageHeader } from "@/components/common/page";
import { useDB } from "@/data/store";
import { useL } from "@/lib/i18n";
import { Agenda, type AgendaItem } from "../agenda";
import { ACTIVE_ENROLLMENT } from "../logic";
import { useMyViews } from "./data";

export function LearnPlanningPage() {
  const t = useTranslations("lms.learn.planning");
  const db = useDB();
  const l = useL();
  const views = useMyViews();
  const items = useMemo<AgendaItem[]>(
    () =>
      views
        .filter((v) => ACTIVE_ENROLLMENT[v.enrollment.status])
        .flatMap((v) =>
          v.slots.map((s) => {
            const room = s.roomId ? db.rooms[s.roomId] : undefined;
            return {
              id: s.id,
              date: s.date,
              start: s.start,
              end: s.end,
              status: s.status,
              title: l(v.course.title),
              subtitle: [l(s.topic), room ? l(room.name) : null].filter(Boolean).join(" · "),
              color: db.categories[v.course.categoryId]?.color ?? "#0f7b7b",
              href: `/learn/course/?enrollment=${v.enrollment.id}`,
            };
          }),
        ),
    [views, db, l],
  );
  return (
    <div className="animate-fade-in">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <Agenda items={items} />
    </div>
  );
}
