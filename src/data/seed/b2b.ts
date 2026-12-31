import type { B2BRequest, B2BStatus, Company, Modality } from "@/domain/types";
import { addDays } from "@/lib/dates";
import { L, SITE_HM, SITE_SS, U, at, phone, type SeedCtx } from "./ctx";

export function buildCompanies(ctx: SeedCtx): void {
  const { db, rng } = ctx;
  const hotel = L("Hôtellerie", "Hospitality", "الفندقة");
  const specs: [string, string, string, string, Company["sector"], [string, string, string?][]][] = [
    ["cmp_jasmin", "Hôtel Jasmin Bleu", "Hammamet", SITE_HM, hotel, [["Walid Sassi", "Responsable RH", "walid.sassi@jasminbleu.tn"], ["Sabrine Hadded", "Directrice d'hébergement"]]],
    ["cmp_orangers", "Résidence Les Orangers", "Hammamet", SITE_HM, hotel, [["Nabil Toumi", "Directeur"]]],
    ["cmp_darbahr", "Hôtel Dar El Bahr", "Nabeul", SITE_HM, hotel, [["Imen Kefi", "Responsable formation"], ["Habib Rekik", "Directeur général"]]],
    ["cmp_horizon", "Résidence Horizon Bay", "Sousse", SITE_SS, hotel, [["Lobna Chakroun", "Responsable RH"], ["Ghassen Zribi", "Chef de réception"]]],
    ["cmp_lespins", "Centre de santé Les Pins", "Sousse", SITE_SS, L("Santé", "Healthcare", "الصحة"), [["Dorra Masmoudi", "Responsable restauration"]]],
    ["cmp_medina", "Groupe Medina Events", "Hammamet", SITE_HM, L("Événementiel", "Events", "تنظيم التظاهرات"), [["Achraf Sghaier", "Gérant"], ["Rahma Brahmi", "Cheffe de projet"], ["Malek Selmi", "Responsable logistique"]]],
    ["cmp_port", "Café-Resto Le Port", "Sousse", SITE_SS, L("Restauration", "Restaurants", "المطاعم"), [["Moez Fourati", "Propriétaire"]]],
    ["cmp_kantaoui", "Agence Kantaoui Voyages", "Sousse", SITE_SS, L("Tourisme", "Tourism", "السياحة"), [["Syrine Arfaoui", "Directrice d'agence"], ["Oussama Nasri", "Responsable des guides"]]],
  ];
  for (const [id, name, city, siteId, sector, contacts] of specs) {
    const domain = `${id.slice(4)}.tn`;
    db.companies[id] = {
      id,
      siteId,
      name,
      sector,
      city,
      taxId: `${rng.int(1000000, 1999999)}/${rng.pick(["A", "B", "M"])}/${rng.pick(["M", "N", "P"])}/000`,
      contacts: contacts.map(([cname, role, email], i) => {
        const c: Company["contacts"][number] = {
          id: `${id.replace("cmp_", "cc_")}_${i + 1}`,
          name: cname,
          role,
          email: email ?? `${cname.split(" ")[0]!.toLowerCase()}@${domain}`,
          phone: phone(rng),
        };
        if (id === "cmp_jasmin" && i === 0) c.userId = U.walid;
        return c;
      }),
    };
  }
}

const FLOW: B2BStatus[] = ["new", "qualifying", "proposal_sent", "accepted", "scheduled", "in_delivery", "delivered", "closed"];

interface RequestSpec {
  id: string;
  companyId: string;
  status: B2BStatus;
  courses: string[];
  headcount: number;
  from: string;
  to: string;
  modality: Modality;
  location: B2BRequest["location"];
  created: string;
  need: string;
  amountTnd?: number;
  lostReason?: string;
}

const REQUESTS: RequestSpec[] = [
  { id: "b2b_01", companyId: "cmp_jasmin", status: "new", courses: ["crs_sof100"], headcount: 10, from: "2027-03-01", to: "2027-03-31", modality: "presentiel", location: "client_premises", created: "2027-01-13",
    need: "Former l'équipe de réception à la gestion des réclamations avant la haute saison." },
  { id: "b2b_02", companyId: "cmp_lespins", status: "new", courses: ["crs_hyg100"], headcount: 8, from: "2027-02-15", to: "2027-03-15", modality: "hybride", location: "on_site_hlv", created: "2027-01-11",
    need: "Mise à niveau HACCP du personnel de la cuisine centrale." },
  { id: "b2b_03", companyId: "cmp_medina", status: "qualifying", courses: ["crs_mgt200", "crs_sof100"], headcount: 6, from: "2027-03-01", to: "2027-04-30", modality: "presentiel", location: "on_site_hlv", created: "2026-12-18",
    need: "Accompagner les chefs de projet dans l'encadrement des extras lors des grands événements." },
  { id: "b2b_04", companyId: "cmp_port", status: "qualifying", courses: ["crs_hyg100"], headcount: 5, from: "2027-02-01", to: "2027-02-28", modality: "presentiel", location: "client_premises", created: "2027-01-05",
    need: "Formation hygiène pour l'équipe de salle et de cuisine suite à un contrôle sanitaire." },
  { id: "b2b_05", companyId: "cmp_kantaoui", status: "scheduled", courses: ["crs_lng130"], headcount: 7, from: "2027-02-20", to: "2027-03-31", modality: "hybride", location: "on_site_hlv", created: "2026-11-11", amountTnd: 5250,
    need: "Initiation à l'allemand pour les guides accompagnant la clientèle germanophone." },
  { id: "b2b_06", companyId: "cmp_jasmin", status: "in_delivery", courses: ["crs_hyg100"], headcount: 12, from: "2027-01-10", to: "2027-01-25", modality: "hybride", location: "on_site_hlv", created: "2026-11-20", amountTnd: 3780,
    need: "Certifier l'ensemble de la brigade de cuisine HACCP avant l'audit de la chaîne." },
  { id: "b2b_07", companyId: "cmp_horizon", status: "delivered", courses: ["crs_sof100"], headcount: 12, from: "2026-11-01", to: "2026-11-30", modality: "hybride", location: "on_site_hlv", created: "2026-09-28", amountTnd: 4100,
    need: "Améliorer les notes de satisfaction client sur les plateformes de réservation." },
  { id: "b2b_08", companyId: "cmp_orangers", status: "closed", courses: ["crs_hyg100", "crs_sec110"], headcount: 10, from: "2026-11-01", to: "2026-11-30", modality: "presentiel", location: "on_site_hlv", created: "2026-09-15", amountTnd: 6200,
    need: "Pack obligatoire hygiène + sécurité incendie pour le personnel saisonnier." },
  { id: "b2b_09", companyId: "cmp_darbahr", status: "proposal_sent", courses: ["crs_hot101", "crs_lng110"], headcount: 8, from: "2027-03-01", to: "2027-05-31", modality: "hybride", location: "on_site_hlv", created: "2026-12-10", amountTnd: 14800,
    need: "Professionnaliser les nouveaux serveurs et renforcer leur anglais avant l'été." },
  { id: "b2b_10", companyId: "cmp_horizon", status: "proposal_sent", courses: ["crs_lng130"], headcount: 6, from: "2027-03-15", to: "2027-04-30", modality: "hybride", location: "online", created: "2026-12-22", amountTnd: 4500,
    need: "Allemand d'accueil pour la réception (clientèle de tour-opérateurs)." },
  { id: "b2b_11", companyId: "cmp_darbahr", status: "accepted", courses: ["crs_hot210"], headcount: 6, from: "2027-04-01", to: "2027-04-30", modality: "presentiel", location: "client_premises", created: "2026-11-25", amountTnd: 4800,
    need: "Former deux gouvernantes et quatre valets de chambre aux standards de contrôle." },
  { id: "b2b_12", companyId: "cmp_port", status: "lost", courses: ["crs_bur100"], headcount: 3, from: "2026-12-01", to: "2026-12-31", modality: "distanciel", location: "online", created: "2026-10-20", amountTnd: 1350,
    need: "Suivi des stocks et des marges sur Excel.", lostReason: "budget" },
];

export function buildB2BRequests(ctx: SeedCtx): void {
  const { db } = ctx;
  const sessionsByRequest = new Map<string, string[]>();
  for (const s of Object.values(db.sessions)) {
    if (!s.b2bRequestId) continue;
    sessionsByRequest.set(s.b2bRequestId, [...(sessionsByRequest.get(s.b2bRequestId) ?? []), s.id]);
  }
  for (const r of REQUESTS) {
    const company = db.companies[r.companyId]!;
    const owner = company.siteId === SITE_HM ? U.hichem : U.rim;
    const steps = r.status === "lost" ? (["new", "qualifying", "lost"] as B2BStatus[]) : FLOW.slice(0, FLOW.indexOf(r.status) + 1);
    const history = steps.map((status, i) => {
      const h: B2BRequest["history"][number] = { status, at: at(addDays(r.created, i * 6), "10:30"), by: owner };
      if (status === "lost") h.comment = "Budget formation 2027 non validé par le client";
      if (status === "proposal_sent") h.comment = "Proposition envoyée par e-mail";
      return h;
    });
    const req: B2BRequest = {
      id: r.id,
      siteId: company.siteId,
      companyId: r.companyId,
      contactId: company.contacts[0]!.id,
      need: r.need,
      courseIds: r.courses,
      headcount: r.headcount,
      preferredFrom: r.from,
      preferredTo: r.to,
      preferredModality: r.modality,
      location: r.location,
      status: r.status,
      ownerUserId: owner,
      sessionIds: sessionsByRequest.get(r.id) ?? [],
      history,
      createdAt: at(r.created, "09:15"),
    };
    if (r.amountTnd) req.estimatedAmountMillimes = r.amountTnd * 1000;
    if (r.lostReason) req.lostReason = r.lostReason;
    db.b2bRequests[req.id] = req;
  }
}
