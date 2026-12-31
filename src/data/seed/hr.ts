import type { Contract, ContractType, DepartmentKind, Employee, LeaveType, LocalizedText } from "@/domain/types";
import { addDays } from "@/lib/dates";
import { L, SITE_ID, WS_REST, WS_STD, pad, phone, slug, type SeedCtx, type SiteCode } from "./ctx";
import { FIRST_NAMES_F, FIRST_NAMES_M, LAST_NAMES, STREETS, CITY_OF } from "./names";
import { depId } from "./org";

const POSITIONS: Record<string, LocalizedText> = {
  sysadmin: L("Administrateur système groupe", "Group systems administrator", "مسؤول أنظمة المجموعة"),
  dg: L("Directrice générale", "Managing director", "المديرة العامة"),
  siteMgr: L("Responsable de site", "Site manager", "مسؤول الموقع"),
  hrGroup: L("Responsable RH groupe", "Group HR manager", "مسؤولة الموارد البشرية للمجموعة"),
  hrSite: L("Responsable RH site", "Site HR manager", "مسؤول الموارد البشرية بالموقع"),
  trainingMgr: L("Responsable formation", "Training manager", "مسؤول التكوين"),
  finance: L("Responsable financière", "Finance manager", "المسؤولة المالية"),
  trainerService: L("Formatrice service en salle", "Restaurant service trainer", "مكوِّنة في خدمة القاعة"),
  hrisAdmin: L("Administratrice SIRH", "HRIS administrator", "مسؤولة نظام معلومات الموارد البشرية"),
  chefTrainer: L("Chef formateur cuisine", "Head chef trainer", "رئيس طهاة مكوِّن"),
  trainerHygiene: L("Formatrice hygiène & qualité", "Hygiene & quality trainer", "مكوِّنة في النظافة والجودة"),
  trainerReception: L("Formateur réception", "Front office trainer", "مكوِّن في الاستقبال"),
  trainerLang: L("Formatrice langues", "Language trainer", "مكوِّنة لغات"),
  trainerOffice: L("Formateur bureautique", "Office software trainer", "مكوِّن في البرمجيات المكتبية"),
  trainerSoft: L("Formatrice relation client", "Customer relations trainer", "مكوِّنة في العلاقة مع الحرفاء"),
  commis: L("Commis de cuisine", "Kitchen assistant", "مساعد طباخ"),
  waiter: L("Serveur·se", "Waiter", "نادل"),
  chefRang: L("Chef de rang", "Head waiter", "رئيس صف"),
  dishwasher: L("Plongeur·se", "Dishwasher", "عامل غسل الأواني"),
  maitreHotel: L("Maître d'hôtel", "Restaurant manager", "رئيس النُّدُل"),
  eventOfficer: L("Chargé·e d'événements", "Events officer", "مكلَّف بالتظاهرات"),
  logistics: L("Coordinateur·rice logistique", "Logistics coordinator", "منسِّق لوجستي"),
  adminAssistant: L("Assistant·e administratif·ve", "Administrative assistant", "مساعد إداري"),
  accountant: L("Comptable", "Accountant", "محاسب"),
  receptionist: L("Agent·e d'accueil", "Receptionist", "عون استقبال"),
  registrar: L("Chargé·e de scolarité", "Student records officer", "مكلَّف بشؤون المتكوِّنين"),
  adminAgent: L("Agente administrative", "Administrative officer", "عونة إدارية"),
  pedaAssistant: L("Assistant·e pédagogique", "Teaching assistant", "مساعد بيداغوجي"),
  planner: L("Chargé·e de planification", "Scheduling officer", "مكلَّف بالتخطيط"),
  hrAssistant: L("Assistant·e RH", "HR assistant", "مساعد موارد بشرية"),
  payroll: L("Gestionnaire paie", "Payroll officer", "مكلَّف بالأجور"),
  supervisor: L("Surveillant·e pédagogique", "Academic supervisor", "مراقب بيداغوجي"),
  counselor: L("Conseiller·e d'orientation", "Guidance counsellor", "مستشار توجيه"),
  execAssistant: L("Assistant·e de direction", "Executive assistant", "مساعد إدارة"),
};

const GEN_POSITIONS: Partial<Record<DepartmentKind, string[]>> = {
  restauration: ["commis", "waiter", "chefRang", "dishwasher", "maitreHotel", "waiter"],
  evenementiel: ["eventOfficer", "logistics"],
  administration: ["adminAssistant", "accountant", "receptionist", "registrar"],
  formation: ["pedaAssistant", "planner"],
  rh: ["hrAssistant", "payroll"],
  pedagogie: ["supervisor", "counselor", "supervisor"],
  direction: ["execAssistant"],
};

interface PersonSpec {
  site: SiteCode;
  n: number;
  first?: string;
  last?: string;
  gender?: "f" | "m";
  dept: DepartmentKind;
  position?: string;
  hireDate?: string;
  endDate?: string;
  contract?: ContractType;
  salary?: number; // TND
}

const NAMED: PersonSpec[] = [
  { site: "HM", n: 1, first: "Sami", last: "Ben Salah", gender: "m", dept: "direction", position: "sysadmin", hireDate: "2019-03-01", salary: 3800 },
  { site: "HM", n: 2, first: "Leïla", last: "Trabelsi", gender: "f", dept: "direction", position: "dg", hireDate: "2018-09-01", salary: 7200 },
  { site: "HM", n: 3, first: "Karim", last: "Jaziri", gender: "m", dept: "direction", position: "siteMgr", hireDate: "2019-01-07", salary: 4600 },
  { site: "HM", n: 4, first: "Nadia", last: "Mansour", gender: "f", dept: "rh", position: "hrGroup", hireDate: "2019-06-03", salary: 4400 },
  { site: "HM", n: 5, first: "Hichem", last: "Bouazizi", gender: "m", dept: "formation", position: "trainingMgr", hireDate: "2020-02-03", salary: 4300 },
  { site: "HM", n: 6, first: "Olfa", last: "Riahi", gender: "f", dept: "administration", position: "finance", hireDate: "2020-10-01", salary: 4200 },
  { site: "HM", n: 7, first: "Yosra", last: "Hammami", gender: "f", dept: "formation", position: "trainerService", hireDate: "2021-09-01", salary: 2400 },
  { site: "HM", n: 8, first: "Faten", last: "Lahmar", gender: "f", dept: "rh", position: "hrisAdmin", hireDate: "2022-04-04", salary: 3100 },
  { site: "HM", n: 9, first: "Anis", last: "Khemiri", gender: "m", dept: "restauration", position: "chefTrainer", hireDate: "2019-09-02", salary: 2900 },
  { site: "HM", n: 10, first: "Sarra", last: "Ben Amor", gender: "f", dept: "formation", position: "trainerHygiene", hireDate: "2022-01-10", salary: 2300 },
  { site: "HM", n: 11, first: "Slim", last: "Baccouche", gender: "m", dept: "formation", position: "trainerReception", hireDate: "2023-02-01", salary: 2200 },
  { site: "HM", n: 12, first: "Bilel", last: "Naceur", gender: "m", dept: "restauration", position: "commis", hireDate: "2024-03-04", salary: 1050 },
  { site: "SS", n: 1, first: "Amira", last: "Gharbi", gender: "f", dept: "direction", position: "siteMgr", hireDate: "2021-02-01", salary: 4500 },
  { site: "SS", n: 2, first: "Mourad", last: "Zouari", gender: "m", dept: "rh", position: "hrSite", hireDate: "2021-03-15", salary: 3300 },
  { site: "SS", n: 3, first: "Rim", last: "Ayari", gender: "f", dept: "formation", position: "trainingMgr", hireDate: "2021-05-03", salary: 3500 },
  { site: "SS", n: 4, first: "Ines", last: "Khelifi", gender: "f", dept: "administration", position: "adminAgent", hireDate: "2022-09-01", salary: 1350 },
  { site: "SS", n: 5, first: "Hela", last: "Bouslama", gender: "f", dept: "formation", position: "trainerLang", hireDate: "2021-09-01", salary: 2300 },
  { site: "SS", n: 6, first: "Khaled", last: "Mabrouk", gender: "m", dept: "formation", position: "trainerOffice", hireDate: "2022-02-14", salary: 2200 },
  { site: "SS", n: 7, first: "Nour", last: "Dhaouadi", gender: "f", dept: "pedagogie", position: "trainerSoft", hireDate: "2023-09-01", salary: 2150 },
  // Leavers (history)
  { site: "HM", n: 27, first: "Sonia", last: "Mejri", gender: "f", dept: "administration", position: "receptionist", hireDate: "2020-05-04", endDate: "2026-11-30", salary: 1300 },
];

/** Generated active employees per department (HM 14 → 26 active, SS 12 → 19 active). */
const GENERATED: [SiteCode, DepartmentKind, number][] = [
  ["HM", "restauration", 6], ["HM", "evenementiel", 3], ["HM", "administration", 3], ["HM", "formation", 1], ["HM", "rh", 1],
  ["SS", "administration", 4], ["SS", "pedagogie", 4], ["SS", "formation", 2], ["SS", "rh", 1], ["SS", "direction", 1],
];

const SALARY_RANGE: Record<string, [number, number]> = {
  restauration: [950, 1500], evenementiel: [1300, 1900], administration: [1200, 1900], formation: [1500, 2200],
  rh: [1500, 2100], pedagogie: [1300, 1800], direction: [1500, 2000],
};

export function buildEmployees(ctx: SeedCtx): void {
  const { db, rng } = ctx;
  const specs: PersonSpec[] = [...NAMED];
  const counters: Record<SiteCode, number> = { HM: 13, SS: 8, NB: 1 };
  for (const [site, dept, count] of GENERATED) {
    for (let i = 0; i < count; i++) specs.push({ site, n: counters[site]++, dept });
  }
  specs.push({ site: "HM", n: 28, dept: "restauration", endDate: "2026-10-31" });
  specs.push({ site: "SS", n: 20, dept: "administration", endDate: "2026-12-31" });
  for (let i = 1; i <= 4; i++) specs.push({ site: "NB", n: i, dept: i <= 3 ? "formation" : "administration", endDate: "2026-09-30" });

  // Contract mix for generated active employees: CDI 8, CDD 11, SIVP 3, Karama 2, stage 2 (+19 named CDI).
  const genTypes = rng.shuffle<ContractType>([
    ...Array<ContractType>(8).fill("cdi"), ...Array<ContractType>(11).fill("cdd"),
    "sivp", "sivp", "sivp", "karama", "karama", "stage", "stage",
  ]);
  const endingDates = ["2027-01-31", "2027-02-05", "2027-02-12"];
  // The first three CDDs end within 30 days of the demo date (contract alert).
  let endingCdd = 0;
  const usedNames = new Set<string>(NAMED.map((p) => `${p.first} ${p.last}`));
  let genIdx = 0;

  for (const p of specs) {
    const gender = p.gender ?? (rng.chance(0.5) ? "f" : "m");
    let first = p.first;
    let last = p.last;
    while (!first || !last || usedNames.has(`${first} ${last}`)) {
      first = rng.pick(gender === "f" ? FIRST_NAMES_F : FIRST_NAMES_M);
      last = rng.pick(LAST_NAMES);
    }
    usedNames.add(`${first} ${last}`);
    // Named people (test accounts, plans/03) keep their own name. The draws above still run so
    // the PRNG sequence, and with it the rest of the seed, stays unchanged.
    if (p.first && p.last) {
      first = p.first;
      last = p.last;
    }
    const siteLower = p.site.toLowerCase() as "hm" | "ss" | "nb";
    const id = `emp_${siteLower}_${pad(p.n)}`;
    const isNamed = p.first !== undefined;
    const left = p.endDate !== undefined;
    const type: ContractType = p.contract ?? (isNamed || left ? "cdi" : genTypes[genIdx++] ?? "cdi");
    const hireDate =
      p.hireDate ??
      (type === "cdi" ? `${rng.int(2018, 2024)}-${pad(rng.int(1, 12), 2)}-01`
        : type === "stage" ? "2026-10-01"
        : `${rng.pick(["2025", "2026"])}-${pad(rng.int(1, 9), 2)}-01`);
    const posKey = p.position ?? rng.pick(GEN_POSITIONS[p.dept] ?? ["adminAssistant"]);
    const rest = p.dept === "restauration";
    const [smin, smax] = SALARY_RANGE[p.dept] ?? [1200, 1800];
    const salaryTnd =
      p.salary ?? (type === "sivp" || type === "karama" ? rng.int(550, 700) : type === "stage" ? 250 : rng.int(smin, smax));
    const cin = `${rng.pick(["0", "1"])}${rng.int(1000000, 9999999)}`;
    const relFirst = rng.pick(rng.chance(0.5) ? FIRST_NAMES_F : FIRST_NAMES_M);

    const contractId = `ctr_${siteLower}_${pad(p.n)}_1`;
    const emp: Employee = {
      id,
      siteId: SITE_ID[p.site],
      departmentId: depId(siteLower, p.dept),
      matricule: `${p.site}-${pad(p.n, 4)}`,
      firstName: first,
      lastName: last,
      gender,
      birthDate: `${rng.int(1970, 2002)}-${pad(rng.int(1, 12), 2)}-${pad(rng.int(1, 28), 2)}`,
      cin,
      phone: phone(rng),
      email: `${slug(first)}.${slug(last)}@hlv.tn`,
      address: `${rng.int(2, 180)} ${rng.pick(STREETS[p.site])}, ${CITY_OF[p.site]}`,
      position: POSITIONS[posKey]!,
      hireDate,
      status: left ? "left" : "active",
      currentContractId: contractId,
      workScheduleId: rest ? WS_REST : WS_STD,
      documents: [],
      emergencyContact: `${relFirst} ${last} — ${phone(rng)}`,
    };
    if (p.endDate) emp.endDate = p.endDate;
    // Reporting line: site managers report to the MD, everyone else to their site manager.
    if (id !== "emp_hm_002") {
      emp.managerEmployeeId =
        id === "emp_hm_003" || id === "emp_ss_001" || id === "emp_hm_001" || id === "emp_hm_004" || p.site === "NB"
          ? "emp_hm_002"
          : p.site === "HM" ? "emp_hm_003" : "emp_ss_001";
    }
    db.employees[id] = emp;

    const weeklyHours = rest ? 48 : 40;
    const c: Contract = {
      id: contractId,
      employeeId: id,
      type,
      startDate: hireDate,
      weeklyHours,
      grossMonthlyMillimes: salaryTnd * 1000,
      status: left ? "ended" : "active",
    };
    if (left) c.endDate = p.endDate;
    else if (type === "cdd") {
      c.endDate = endingCdd < 3 ? endingDates[endingCdd++]! : rng.pick(["2027-06-30", "2027-08-31", "2027-12-31"]);
      c.trialEndDate = addDays(hireDate, 90);
    } else if (type === "sivp" || type === "karama") c.endDate = addDays(hireDate, 364);
    else if (type === "stage") c.endDate = "2027-03-31";
    if (c.endDate && c.endDate < "2027-01-15" && !left) c.endDate = rng.pick(["2027-04-30", "2027-05-31"]);
    db.contracts[c.id] = c;

    // History: some permanent staff first had a fixed-term contract.
    if (type === "cdi" && !isNamed && rng.chance(0.4)) {
      const prevStart = addDays(hireDate, -365);
      const prev: Contract = {
        id: `ctr_${siteLower}_${pad(p.n)}_0`,
        employeeId: id,
        type: "cdd",
        startDate: prevStart,
        endDate: addDays(hireDate, -1),
        weeklyHours,
        grossMonthlyMillimes: Math.round(salaryTnd * 0.9) * 1000,
        status: "ended",
      };
      db.contracts[prev.id] = prev;
    }
  }
}

export function buildLeaveTypes(ctx: SeedCtx): void {
  const types: LeaveType[] = [
    { id: "lt_cp", code: "CP", label: L("Congé payé", "Paid leave", "عطلة خالصة الأجر"), paid: true, countsAgainstBalance: true, requiresDocument: false, color: "#2563eb" },
    { id: "lt_mal", code: "MAL", label: L("Maladie", "Sick leave", "عطلة مرض"), paid: true, countsAgainstBalance: false, requiresDocument: true, color: "#dc2626" },
    { id: "lt_exc", code: "EXC", label: L("Congé exceptionnel", "Special leave", "عطلة استثنائية"), paid: true, countsAgainstBalance: false, requiresDocument: true, color: "#9333ea" },
    { id: "lt_ss", code: "SS", label: L("Congé sans solde", "Unpaid leave", "عطلة دون أجر"), paid: false, countsAgainstBalance: false, requiresDocument: false, color: "#64748b" },
    { id: "lt_mat", code: "MAT", label: L("Congé maternité", "Maternity leave", "عطلة أمومة"), paid: true, countsAgainstBalance: false, requiresDocument: true, color: "#db2777" },
    { id: "lt_form", code: "FORM", label: L("Formation", "Training leave", "عطلة تكوين"), paid: true, countsAgainstBalance: false, requiresDocument: false, color: "#059669" },
    { id: "lt_abs_inj", code: "ABS_INJ", label: L("Absence injustifiée", "Unjustified absence", "غياب غير مبرَّر"), paid: false, countsAgainstBalance: false, requiresDocument: false, color: "#b91c1c" },
  ];
  for (const t of types) ctx.db.leaveTypes[t.id] = t;
}
