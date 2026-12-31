import type { Department, DepartmentKind, Holiday, Site, WorkSchedule } from "@/domain/types";
import { L, SITE_HM, SITE_NB, SITE_SS, U, WS_REST, WS_STD, type SeedCtx } from "./ctx";

/** Department id for a site code + kind, e.g. dep_hm_rh. */
export const depId = (site: "hm" | "ss" | "nb", kind: string): string => `dep_${site}_${kind}`;

export function buildOrg(ctx: SeedCtx): void {
  const { db } = ctx;

  const schedules: WorkSchedule[] = [
    {
      id: WS_STD,
      name: L("Standard 40h", "Standard 40h", "الدوام العادي 40 ساعة"),
      weeklyHours: 40,
      days: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: "08:00", end: "17:00", breakMinutes: 60 })),
    },
    {
      id: WS_REST,
      name: L("Restauration 48h (coupure)", "Catering 48h (split shift)", "المطاعم 48 ساعة (دوام متقطع)"),
      weeklyHours: 48,
      days: [1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "09:00", end: "22:00", breakMinutes: 300 })),
    },
  ];
  for (const s of schedules) db.workSchedules[s.id] = s;

  const sites: Site[] = [
    {
      id: SITE_HM,
      code: "HM",
      name: L("HLV Hammamet", "HLV Hammamet", "مدرسة HLV الحمامات"),
      city: L("Hammamet", "Hammamet", "الحمامات"),
      address: "12 Avenue de la République, 8050 Hammamet",
      phone: "+216 72 280 100",
      status: "active",
      openedAt: "2018-09-01",
      activities: ["formation_pro", "b2b", "restauration", "evenementiel"],
      color: "#0f766e",
      settings: { workScheduleId: WS_STD, defaultSessionCapacity: 16, attendanceGraceMinutes: 10, localHolidays: [] },
    },
    {
      id: SITE_SS,
      code: "SS",
      name: L("HLV Sousse", "HLV Sousse", "مدرسة HLV سوسة"),
      city: L("Sousse", "Sousse", "سوسة"),
      address: "45 Boulevard du 14 Janvier, 4000 Sousse",
      phone: "+216 73 220 450",
      status: "active",
      openedAt: "2021-02-01",
      activities: ["formation_pro", "formation_initiale", "b2b"],
      color: "#7c3aed",
      settings: { workScheduleId: WS_STD, defaultSessionCapacity: 18, attendanceGraceMinutes: 10, localHolidays: [] },
    },
    {
      id: SITE_NB,
      code: "NB",
      name: L("HLV Nabeul", "HLV Nabeul", "مدرسة HLV نابل"),
      city: L("Nabeul", "Nabeul", "نابل"),
      address: "8 Avenue Farhat Hached, 8000 Nabeul",
      phone: "+216 72 285 300",
      status: "inactive",
      openedAt: "2025-01-06",
      deactivatedAt: "2026-09-30",
      deactivationReason: "Activité regroupée sur le site de Hammamet",
      activities: ["formation_pro"],
      color: "#b45309",
      settings: { workScheduleId: WS_STD, defaultSessionCapacity: 14, attendanceGraceMinutes: 10, localHolidays: [] },
    },
  ];
  for (const s of sites) db.sites[s.id] = s;

  const deps: [site: "hm" | "ss" | "nb", kind: DepartmentKind, manager: string | undefined, active: boolean][] = [
    ["hm", "direction", U.karim, true],
    ["hm", "rh", U.nadia, true],
    ["hm", "formation", U.hichem, true],
    ["hm", "administration", U.olfa, true],
    ["hm", "restauration", undefined, true],
    ["hm", "evenementiel", undefined, true],
    ["ss", "direction", U.amira, true],
    ["ss", "rh", U.mourad, true],
    ["ss", "formation", U.rim, true],
    ["ss", "administration", U.amira, true],
    ["ss", "pedagogie", U.rim, true],
    ["nb", "formation", undefined, false],
    ["nb", "administration", undefined, false],
  ];
  for (const [site, kind, managerUserId, active] of deps) {
    const d: Department = { id: depId(site, kind), siteId: `site_${site}`, kind, active };
    if (kind === "pedagogie") d.name = L("Pédagogie initiale", "Initial training", "التكوين الأساسي");
    if (managerUserId) d.managerUserId = managerUserId;
    db.departments[d.id] = d;
  }

  // National holidays (list "à confirmer": religious dates depend on the lunar calendar).
  const holidays: [string, string, string, string][] = [
    ["2026-10-15", "Fête de l'Évacuation", "Evacuation Day", "عيد الجلاء"],
    ["2026-12-17", "Fête de la Révolution", "Revolution Day", "عيد الثورة"],
    ["2027-01-01", "Jour de l'An", "New Year's Day", "رأس السنة الميلادية"],
    ["2027-01-14", "Fête de la Révolution et de la Jeunesse (à confirmer)", "Revolution and Youth Day (to be confirmed)", "عيد الثورة والشباب (يُؤكَّد لاحقًا)"],
    ["2027-03-09", "Aïd el-Fitr (à confirmer)", "Eid al-Fitr (to be confirmed)", "عيد الفطر (يُؤكَّد لاحقًا)"],
    ["2027-03-10", "Aïd el-Fitr — 2e jour (à confirmer)", "Eid al-Fitr — day 2 (to be confirmed)", "عيد الفطر — اليوم الثاني (يُؤكَّد لاحقًا)"],
    ["2027-03-20", "Fête de l'Indépendance", "Independence Day", "عيد الاستقلال"],
    ["2027-03-21", "Journée de la Jeunesse", "Youth Day", "عيد الشباب"],
  ];
  for (const [date, fr, en, ar] of holidays) {
    const h: Holiday = { id: `hol_${date.replaceAll("-", "")}`, date, label: L(fr, en, ar) };
    db.holidays[h.id] = h;
    ctx.holidays.add(date);
  }
}
