import type { Learner, Room, Trainer } from "@/domain/types";
import { L, SITE_HM, SITE_SS, U, pad, phone, slug, type SeedCtx } from "./ctx";
import { makeUser } from "./accounts";
import { FIRST_NAMES_F, FIRST_NAMES_M, LAST_NAMES } from "./names";

export function buildRooms(ctx: SeedCtx): void {
  const rooms: [string, string | null, [string, string, string], number, Room["kind"], string[]][] = [
    ["room_hm_a", SITE_HM, ["Salle A", "Room A", "القاعة أ"], 20, "classroom", ["vidéoprojecteur", "tableau blanc"]],
    ["room_hm_b", SITE_HM, ["Salle B", "Room B", "القاعة ب"], 16, "classroom", ["écran", "tableau blanc"]],
    ["room_hm_cuisine", SITE_HM, ["Cuisine pédagogique", "Training kitchen", "المطبخ البيداغوجي"], 12, "kitchen", ["12 postes", "cellule de refroidissement", "four mixte"]],
    ["room_hm_resto", SITE_HM, ["Restaurant d'application", "Training restaurant", "مطعم التطبيق"], 30, "restaurant", ["30 couverts", "bar", "guéridons"]],
    ["room_hm_info", SITE_HM, ["Salle informatique", "Computer room", "قاعة الإعلامية"], 14, "lab", ["14 postes", "vidéoprojecteur"]],
    ["room_ss_1", SITE_SS, ["Salle 1", "Room 1", "القاعة 1"], 24, "classroom", ["vidéoprojecteur", "tableau blanc"]],
    ["room_ss_2", SITE_SS, ["Salle 2", "Room 2", "القاعة 2"], 18, "classroom", ["écran interactif"]],
    ["room_ss_lang", SITE_SS, ["Laboratoire de langues", "Language lab", "مخبر اللغات"], 16, "lab", ["16 cabines", "casques"]],
    ["room_ss_info", SITE_SS, ["Salle informatique", "Computer room", "قاعة الإعلامية"], 12, "lab", ["12 postes"]],
    ["room_virtual", null, ["Classe virtuelle", "Virtual classroom", "القسم الافتراضي"], 50, "virtual", ["visioconférence"]],
  ];
  for (const [id, siteId, [fr, en, ar], capacity, kind, equipment] of rooms) {
    ctx.db.rooms[id] = { id, siteId, name: L(fr, en, ar), capacity, equipment, kind, active: true };
  }
}

interface TrainerSpec {
  id: string;
  first: string;
  last: string;
  employeeId?: string;
  userId?: string;
  cats: string[];
  sites: string[];
  rateTnd?: number;
  days: number[];
  start: string;
  end: string;
  bio: [string, string, string];
  unavailability?: { from: string; to: string; reason: string }[];
}

const TRAINERS: TrainerSpec[] = [
  { id: "trn_hm_01", first: "Yosra", last: "Hammami", employeeId: "emp_hm_007", userId: U.yosra, cats: ["cat_hot", "cat_sof"], sites: [SITE_HM], days: [1, 2, 3, 4, 5], start: "08:00", end: "17:00",
    bio: ["Ancienne cheffe de rang en hôtel 5 étoiles, formatrice en service en salle depuis 2021.", "Former head waitress in a 5-star hotel, restaurant service trainer since 2021.", "رئيسة صف سابقة في فندق خمس نجوم، ومكوِّنة في خدمة القاعة منذ 2021."] },
  { id: "trn_hm_02", first: "Anis", last: "Khemiri", employeeId: "emp_hm_009", cats: ["cat_cui"], sites: [SITE_HM], days: [1, 2, 3, 4, 5], start: "08:00", end: "17:00",
    bio: ["Chef de cuisine, quinze ans d'expérience en hôtellerie balnéaire.", "Head chef with fifteen years in seaside hotels.", "رئيس طهاة بخبرة خمس عشرة سنة في الفنادق الساحلية."] },
  { id: "trn_hm_03", first: "Sarra", last: "Ben Amor", employeeId: "emp_hm_010", cats: ["cat_hyg", "cat_hot"], sites: [SITE_HM], days: [1, 2, 3, 4, 5], start: "08:00", end: "17:30",
    bio: ["Ingénieure qualité agroalimentaire, spécialiste HACCP.", "Food quality engineer, HACCP specialist.", "مهندسة جودة في الصناعات الغذائية، مختصة في منهجية HACCP."] },
  { id: "trn_hm_04", first: "Slim", last: "Baccouche", employeeId: "emp_hm_011", cats: ["cat_hot", "cat_mgt"], sites: [SITE_HM], days: [1, 2, 3, 4, 5], start: "08:00", end: "17:30",
    bio: ["Ancien chef de réception, expert des logiciels hôteliers.", "Former front office manager, hotel software expert.", "رئيس استقبال سابق، خبير في البرمجيات الفندقية."] },
  { id: "trn_ss_01", first: "Hela", last: "Bouslama", employeeId: "emp_ss_005", cats: ["cat_lng"], sites: [SITE_SS], days: [1, 2, 3, 4, 5], start: "08:00", end: "17:00",
    bio: ["Professeure d'anglais certifiée, spécialisée dans le tourisme.", "Certified English teacher specialising in tourism.", "أستاذة إنجليزية معتمدة، مختصة في السياحة."] },
  { id: "trn_ss_02", first: "Khaled", last: "Mabrouk", employeeId: "emp_ss_006", cats: ["cat_bur"], sites: [SITE_SS], days: [1, 2, 3, 4, 5], start: "08:00", end: "17:00",
    bio: ["Formateur bureautique certifié Microsoft.", "Microsoft-certified office software trainer.", "مكوِّن في البرمجيات المكتبية حاصل على شهادة Microsoft."] },
  { id: "trn_ss_03", first: "Nour", last: "Dhaouadi", employeeId: "emp_ss_007", cats: ["cat_sof", "cat_hot"], sites: [SITE_SS], days: [1, 2, 3, 4, 5], start: "08:00", end: "18:00",
    bio: ["Coach en relation client, ancienne responsable qualité d'un club hôtel.", "Customer relations coach, former quality manager of a club hotel.", "مدرّبة في العلاقة مع الحرفاء، مسؤولة جودة سابقة في نادٍ فندقي."] },
  { id: "trn_ext_01", first: "Mehdi", last: "Chaabane", userId: U.mehdi, cats: ["cat_mgt", "cat_sof", "cat_lng"], sites: [SITE_HM, SITE_SS], rateTnd: 45, days: [1, 2, 3, 4, 5], start: "08:00", end: "21:00",
    bio: ["Consultant indépendant en management hôtelier, bilingue anglais.", "Independent hospitality management consultant, fluent in English.", "مستشار مستقل في إدارة الفنادق، يتقن الإنجليزية."],
    unavailability: [{ from: "2027-01-18", to: "2027-01-22", reason: "Mission de conseil à Tunis" }] },
  { id: "trn_ext_02", first: "Lotfi", last: "Belhadj", cats: ["cat_cui", "cat_hyg"], sites: [SITE_HM, SITE_SS], rateTnd: 40, days: [1, 2, 3, 4, 5, 6], start: "08:00", end: "18:00",
    bio: ["Chef pâtissier, ancien meilleur apprenti de Tunisie.", "Pastry chef and former national best apprentice.", "رئيس حلويات، وأفضل متدرّب سابق على المستوى الوطني."] },
  { id: "trn_ext_03", first: "Emna", last: "Saidi", cats: ["cat_bur"], sites: [SITE_HM], rateTnd: 35, days: [1, 3, 5], start: "13:00", end: "18:00",
    bio: ["Formatrice indépendante en bureautique et gestion.", "Freelance trainer in office software and management.", "مكوِّنة مستقلة في البرمجيات المكتبية والتصرّف."] },
  { id: "trn_ext_04", first: "Tarek", last: "Ouali", cats: ["cat_hyg"], sites: [SITE_HM], rateTnd: 38, days: [1, 2, 3], start: "08:00", end: "13:00",
    bio: ["Officier de la protection civile à la retraite, moniteur de secourisme.", "Retired civil protection officer, first-aid instructor.", "ضابط حماية مدنية متقاعد، مدرّب إسعافات أولية."] },
  { id: "trn_ext_05", first: "Mariem", last: "Jlassi", cats: ["cat_lng"], sites: [SITE_SS], rateTnd: 35, days: [1, 2, 3, 4], start: "13:00", end: "20:00",
    bio: ["Traductrice et formatrice en allemand et français.", "Translator and trainer in German and French.", "مترجمة ومكوِّنة في الألمانية والفرنسية."] },
];

export function buildTrainers(ctx: SeedCtx): void {
  const { db, rng } = ctx;
  for (const t of TRAINERS) {
    const emp = t.employeeId ? db.employees[t.employeeId] : undefined;
    const userId = t.userId ?? `usr_${t.id}`;
    const email = emp?.email ?? `${slug(t.first)}.${slug(t.last)}@formateurs-hlv.tn`;
    const tr: Trainer = {
      id: t.id,
      userId,
      type: emp ? "internal" : "external",
      firstName: t.first,
      lastName: t.last,
      email,
      phone: emp?.phone ?? phone(rng),
      specialtyCategoryIds: t.cats,
      siteIds: t.sites,
      bio: L(...t.bio),
      maxHoursPerWeek: emp ? 30 : 20,
      availability: t.days.map((weekday) => ({ weekday, start: t.start, end: t.end })),
      unavailability: (t.unavailability ?? []).map((u, i) => ({ id: `una_${t.id}_${i + 1}`, ...u })),
      avatarColor: rng.pick(["#0f766e", "#7c3aed", "#ea580c", "#2563eb", "#db2777"]),
    };
    if (emp) tr.employeeId = emp.id;
    if (t.rateTnd) tr.hourlyRateMillimes = t.rateTnd * 1000;
    db.trainers[tr.id] = tr;
    if (!t.userId) {
      const site = t.sites;
      db.users[userId] = makeUser({
        id: userId,
        email,
        fullName: `${t.first} ${t.last}`,
        phone: tr.phone,
        locale: "fr",
        employeeId: emp?.id,
        trainerId: tr.id,
        roleAssignments: emp
          ? [{ role: "trainer", scope: { sites: site } }, { role: "employee", scope: { sites: site } }]
          : [{ role: "trainer", scope: { sites: site } }],
      });
    }
  }
}

/** Companies' learner quotas (b2b learners): HM 37, SS 30. */
const B2B_QUOTA: Record<string, [string, number]> = {
  cmp_jasmin: [SITE_HM, 14], cmp_orangers: [SITE_HM, 10], cmp_darbahr: [SITE_HM, 6], cmp_medina: [SITE_HM, 7],
  cmp_horizon: [SITE_SS, 12], cmp_lespins: [SITE_SS, 6], cmp_port: [SITE_SS, 5], cmp_kantaoui: [SITE_SS, 7],
};

export function buildLearners(ctx: SeedCtx): void {
  const { db, rng } = ctx;
  type Slot = { kind: Learner["kind"]; companyId?: string };
  const plan: Record<"hm" | "ss", Slot[]> = { hm: [], ss: [] };
  for (const [companyId, [siteId, n]] of Object.entries(B2B_QUOTA)) {
    for (let i = 0; i < n; i++) plan[siteId === SITE_HM ? "hm" : "ss"].push({ kind: "b2b", companyId });
  }
  // Rami (A13) and Salma (A14) come first.
  const salmaIdx = plan.ss.findIndex((s) => s.companyId === "cmp_horizon");
  const [salmaSlot] = plan.ss.splice(salmaIdx, 1);
  for (let i = 0; i < 87; i++) plan.hm.push({ kind: "individual" });
  for (let i = 0; i < 33; i++) plan.ss.push({ kind: "initial" });
  for (let i = 0; i < 32; i++) plan.ss.push({ kind: "individual" });
  const hm: Slot[] = [{ kind: "individual" }, ...rng.shuffle(plan.hm)];
  const ss: Slot[] = [salmaSlot!, ...rng.shuffle(plan.ss)];

  const usedEmails = new Set<string>();
  for (const [key, slots] of [["hm", hm], ["ss", ss]] as const) {
    slots.forEach((s, i) => {
      const id = `lrn_${key}_${pad(i + 1)}`;
      let first: string;
      let last: string;
      let gender: "f" | "m";
      if (id === "lrn_hm_001") [first, last, gender] = ["Rami", "Ferchichi", "m"];
      else if (id === "lrn_ss_001") [first, last, gender] = ["Salma", "Dridi", "f"];
      else {
        gender = rng.chance(0.5) ? "f" : "m";
        first = rng.pick(gender === "f" ? FIRST_NAMES_F : FIRST_NAMES_M);
        last = rng.pick(LAST_NAMES);
      }
      let email = `${slug(first)}.${slug(last)}@${s.companyId ? `${s.companyId.slice(4)}.tn` : "mail.tn"}`;
      if (id === "lrn_hm_001") email = "rami.ferchichi@hlv.tn";
      if (id === "lrn_ss_001") email = "salma.dridi@hlv.tn";
      for (let n = 2; usedEmails.has(email); n++) email = email.replace(/(\d*)@/, `${n}@`);
      usedEmails.add(email);
      const year = s.kind === "initial" ? rng.int(2005, 2008) : rng.int(1980, 2004);
      const l: Learner = {
        id,
        firstName: first,
        lastName: last,
        email,
        phone: phone(rng),
        gender,
        birthDate: `${year}-${pad(rng.int(1, 12), 2)}-${pad(rng.int(1, 28), 2)}`,
        kind: s.kind,
        siteId: key === "hm" ? SITE_HM : SITE_SS,
        createdAt: `2026-${pad(rng.int(6, 12), 2)}-${pad(rng.int(1, 28), 2)}T${pad(rng.int(8, 17), 2)}:${pad(rng.int(0, 59), 2)}:00+01:00`,
      };
      if (s.companyId) l.companyId = s.companyId;
      if (id === "lrn_hm_001") l.userId = U.rami;
      if (id === "lrn_ss_001") l.userId = U.salma;
      // Earliest enrolment is early October: make sure learners existed before.
      if (l.createdAt > "2026-09-15") l.createdAt = `2026-09-${pad(rng.int(1, 14), 2)}T10:00:00+01:00`;
      db.learners[id] = l;
    });
  }
}
