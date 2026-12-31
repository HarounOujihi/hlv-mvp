import type { Announcement, AnnouncementCategory, Audience, ISODate, ISODateTime, Reaction } from "@/domain/types";
import { inAudience, recipients } from "@/domain/rules/audience";
import { addDays, diffDays, minutesOf, toHHmm } from "@/lib/dates";
import { DEMO_TODAY, L, SITE_HM, SITE_SS, U, at, type SeedCtx } from "./ctx";

const NOW_MIN = 9 * 60 + 30;
const ALL: Audience = { sites: "all", roles: "all" };

interface Spec {
  id: string;
  author: string;
  category: AnnouncementCategory;
  audience: Audience;
  status: Announcement["status"];
  published?: [ISODate, string];
  scheduledFor?: ISODateTime;
  expiresAt?: ISODateTime;
  important?: boolean;
  pinned?: boolean;
  requireAck?: boolean;
  event?: Announcement["event"];
  title: [string, string, string];
  body: [string, string, string];
}

const SPECS: Spec[] = [
  {
    id: "ann_01", author: U.sami, category: "info", audience: ALL, status: "archived", published: ["2026-10-01", "08:30"],
    title: ["Regroupement du site de Nabeul à Hammamet", "Nabeul site merged into Hammamet", "دمج موقع نابل في موقع الحمامات"],
    body: [
      "Depuis le **30 septembre**, les activités du site de Nabeul sont regroupées à Hammamet. L'historique du site reste consultable dans la plateforme.",
      "Since **30 September**, Nabeul site activities have moved to Hammamet. The site's history remains available in the platform.",
      "منذ **30 سبتمبر**، تم تجميع أنشطة موقع نابل في موقع الحمامات. ويبقى سجل الموقع متاحًا للاطلاع في المنصة.",
    ],
  },
  {
    id: "ann_02", author: U.leila, category: "info", audience: ALL, status: "published", published: ["2026-10-05", "09:00"],
    title: ["Bienvenue sur la plateforme HLV", "Welcome to the HLV platform", "مرحبًا بكم في منصة HLV"],
    body: [
      "Chères équipes, chers apprenants,\n\nLa nouvelle plateforme réunit désormais **la formation, les RH et le pilotage** de nos deux sites. Prenez quelques minutes pour découvrir votre espace et n'hésitez pas à nous faire part de vos retours.",
      "Dear teams and learners,\n\nThe new platform now brings together **training, HR and reporting** for both our sites. Take a few minutes to explore your space and feel free to share your feedback.",
      "فرقنا الكريمة، متكوِّنينا الأعزاء،\n\nتجمع المنصة الجديدة من الآن **التكوين والموارد البشرية والقيادة** لموقعينا. خصّصوا بضع دقائق لاكتشاف فضائكم ولا تترددوا في مشاركتنا ملاحظاتكم.",
    ],
  },
  {
    id: "ann_03", author: U.amira, category: "celebration", audience: { sites: [SITE_SS], roles: "all" }, status: "published", published: ["2026-11-20", "16:00"],
    title: ["Bravo à l'équipe de Sousse !", "Well done, Sousse team!", "أحسنتم يا فريق سوسة!"],
    body: [
      "Les évaluations d'octobre donnent une satisfaction moyenne de **4,3/5**. Merci à toutes et à tous pour votre engagement.",
      "October evaluations show an average satisfaction of **4.3/5**. Thank you all for your commitment.",
      "أظهرت تقييمات شهر أكتوبر معدّل رضا قدره **4,3/5**. شكرًا لكم جميعًا على التزامكم.",
    ],
  },
  {
    id: "ann_04", author: U.hichem, category: "training", audience: { sites: [SITE_HM, SITE_SS], roles: ["trainer", "learner"] }, status: "published", published: ["2026-12-01", "10:00"],
    title: ["Lettre de la formation — décembre", "Training newsletter — December", "نشرة التكوين — ديسمبر"],
    body: [
      "Au programme ce mois-ci :\n\n- ouverture du **groupe B** de Service en salle à Hammamet ;\n- nouveaux contenus **HACCP** disponibles en arabe et en anglais ;\n- pensez à compléter vos évaluations de fin de session.",
      "This month:\n\n- **group B** of Restaurant service opens in Hammamet;\n- new **HACCP** content available in Arabic and English;\n- remember to complete your end-of-session evaluations.",
      "في برنامج هذا الشهر:\n\n- انطلاق **المجموعة ب** من دورة خدمة القاعة بالحمامات؛\n- محتوى جديد حول **HACCP** متاح بالعربية والإنجليزية؛\n- لا تنسوا تعمير استبيانات نهاية الدورة.",
    ],
  },
  {
    id: "ann_05", author: U.karim, category: "info", audience: { sites: [SITE_HM], roles: "all", departmentKinds: ["restauration"] }, status: "published", published: ["2026-12-14", "11:00"],
    title: ["Banquets de fin d'année : planning de renfort", "Year-end banquets: extra staffing plan", "مآدب نهاية السنة: جدول التعزيز"],
    body: [
      "Le planning des banquets du **19 au 31 décembre** est affiché en cuisine. Les heures supplémentaires seront validées sur la feuille de service.",
      "The banquet schedule for **19–31 December** is posted in the kitchen. Overtime will be validated on the service sheet.",
      "عُلّق جدول المآدب من **19 إلى 31 ديسمبر** في المطبخ. وستتم المصادقة على الساعات الإضافية في ورقة الخدمة.",
    ],
  },
  {
    id: "ann_06", author: U.leila, category: "celebration", audience: ALL, status: "published", published: ["2026-12-18", "12:00"],
    title: ["Félicitations aux diplômés de l'automne", "Congratulations to our autumn graduates", "تهانينا لخرّيجي دورة الخريف"],
    body: [
      "Plus de **150 attestations** ont été délivrées cet automne sur nos deux sites. Bravo aux apprenants et à leurs formateurs !",
      "More than **150 certificates** were issued this autumn across both sites. Well done to the learners and their trainers!",
      "تم تسليم أكثر من **150 شهادة** هذا الخريف في موقعينا. هنيئًا للمتكوِّنين ولمكوِّنيهم!",
    ],
  },
  {
    id: "ann_07", author: U.nadia, category: "hr", audience: { sites: "all", roles: ["employee"] }, status: "published", published: ["2027-01-04", "09:30"],
    title: ["Calendrier de paie 2027", "2027 payroll calendar", "رزنامة الأجور لسنة 2027"],
    body: [
      "Les variables de paie sont arrêtées le **25 de chaque mois**. Toute demande de congé ou correction de pointage doit être validée avant cette date pour être prise en compte le mois même.",
      "Payroll variables are closed on the **25th of each month**. Leave requests and time corrections must be approved before that date to count for the same month.",
      "تُضبط متغيرات الأجور يوم **25 من كل شهر**. ويجب المصادقة على كل طلب عطلة أو تصحيح للحضور قبل هذا التاريخ ليُحتسب في الشهر نفسه.",
    ],
  },
  {
    id: "ann_08", author: U.leila, category: "event", audience: ALL, status: "published", published: ["2027-01-06", "10:00"], important: true,
    event: { date: "2027-02-06", start: "09:00", end: "17:00", location: L("Restaurant d'application, HLV Hammamet", "Training restaurant, HLV Hammamet", "مطعم التطبيق، HLV الحمامات") },
    title: ["Séminaire annuel HLV", "HLV annual seminar", "الندوة السنوية لـ HLV"],
    body: [
      "Toutes les équipes sont invitées au séminaire annuel : bilan 2026, projets 2027 et déjeuner préparé par les apprenants en cuisine.",
      "All teams are invited to the annual seminar: 2026 review, 2027 projects and a lunch prepared by our cooking learners.",
      "جميع الفرق مدعوّة إلى الندوة السنوية: حصيلة 2026 ومشاريع 2027 وغداء يُعدّه متكوِّنو الطبخ.",
    ],
  },
  {
    id: "ann_09", author: U.nadia, category: "hr", audience: ALL, status: "published", published: ["2027-01-08", "15:00"], expiresAt: "2027-01-15T00:00:00+01:00",
    title: ["Jeudi 14 janvier : jour férié", "Thursday 14 January: public holiday", "الخميس 14 جانفي: يوم عطلة"],
    body: [
      "Les sites seront fermés le **jeudi 14 janvier**. Les séances prévues ce jour-là sont reportées ; consultez votre planning.",
      "Both sites will be closed on **Thursday 14 January**. Slots planned that day are rescheduled; check your schedule.",
      "ستكون المواقع مغلقة يوم **الخميس 14 جانفي**. تُؤجَّل الحصص المبرمجة في ذلك اليوم؛ راجعوا جداولكم.",
    ],
  },
  {
    id: "ann_10", author: U.karim, category: "info", audience: { sites: [SITE_HM], roles: "all" }, status: "published", published: ["2027-01-11", "08:45"], important: true, requireAck: true,
    title: ["Rappel : hygiène en cuisine pédagogique", "Reminder: hygiene in the training kitchen", "تذكير: النظافة في المطبخ البيداغوجي"],
    body: [
      "Avant l'audit HACCP de février :\n\n- tenue complète et **coiffe obligatoire** ;\n- relevés de température **matin et soir** ;\n- aucun produit sans étiquette ni date.\n\nMerci de confirmer votre lecture.",
      "Before the February HACCP audit:\n\n- full uniform and **hair covering required**;\n- temperature readings **morning and evening**;\n- no product without a label and date.\n\nPlease confirm you have read this.",
      "قبل تدقيق HACCP في فيفري:\n\n- لباس كامل و**غطاء الرأس إجباري**؛\n- قراءة درجات الحرارة **صباحًا ومساءً**؛\n- لا منتج دون بطاقة وتاريخ.\n\nالرجاء تأكيد الاطلاع.",
    ],
  },
  {
    id: "ann_11", author: U.amira, category: "event", audience: { sites: [SITE_SS], roles: "all" }, status: "published", published: ["2027-01-12", "14:00"],
    event: { date: "2027-01-27", start: "10:00", end: "12:00", location: L("Laboratoire de langues, HLV Sousse", "Language lab, HLV Sousse", "مخبر اللغات، HLV سوسة") },
    title: ["Inauguration du laboratoire de langues", "Language lab opening", "تدشين مخبر اللغات"],
    body: [
      "Le nouveau laboratoire de **16 cabines** ouvre ses portes. Démonstrations des exercices d'écoute et café d'accueil.",
      "The new **16-booth** lab opens its doors. Listening exercise demos and welcome coffee.",
      "يفتح المخبر الجديد ذو **16 مقصورة** أبوابه. عروض لتمارين الاستماع وقهوة ترحيب.",
    ],
  },
  {
    id: "ann_12", author: U.karim, category: "urgent", audience: { sites: [SITE_HM], roles: "all" }, status: "published", published: [DEMO_TODAY, "08:15"],
    expiresAt: "2027-01-15T18:00:00+01:00", important: true, pinned: true,
    title: ["Coupure d'eau ce matin à Hammamet", "Water cut this morning in Hammamet", "انقطاع الماء هذا الصباح بالحمامات"],
    body: [
      "La SONEDE annonce une coupure d'eau **de 10 h à 14 h**. Les ateliers de cuisine utilisent les réserves ; les sanitaires du bâtiment B sont fermés.",
      "The water utility announces a cut **from 10 am to 2 pm**. Kitchen workshops use the reserve tanks; building B toilets are closed.",
      "تعلن الشركة الوطنية لاستغلال وتوزيع المياه عن انقطاع الماء **من الساعة 10 إلى الساعة 14**. تستعمل ورشات الطبخ الخزانات الاحتياطية وتُغلق دورات المياه بالمبنى ب.",
    ],
  },
  {
    id: "ann_13", author: U.sami, category: "info", audience: ALL, status: "scheduled", scheduledFor: "2027-01-15T10:00:00+01:00",
    title: ["Nouveau : actualités et notifications en temps réel", "New: news feed and real-time notifications", "جديد: الأخبار والإشعارات الفورية"],
    body: [
      "La plateforme affiche désormais un **fil d'actualité** et des **notifications instantanées**. Activez les notifications du système depuis votre profil.",
      "The platform now has a **news feed** and **instant notifications**. Turn on system notifications from your profile.",
      "تعرض المنصة من الآن **شريط أخبار** و**إشعارات فورية**. فعّلوا إشعارات النظام من ملفكم الشخصي.",
    ],
  },
  {
    id: "ann_14", author: U.hichem, category: "training", audience: { sites: [SITE_HM, SITE_SS], roles: ["trainer", "learner"] }, status: "draft",
    title: ["Lettre de la formation — février", "Training newsletter — February", "نشرة التكوين — فيفري"],
    body: [
      "Brouillon : sessions de février, nouvelles inscriptions et rappel des évaluations.",
      "Draft: February sessions, new enrolments and evaluation reminder.",
      "مسودة: دورات فيفري والتسجيلات الجديدة والتذكير بالتقييمات.",
    ],
  },
];

const REACTIONS: Record<AnnouncementCategory, readonly (readonly [Reaction, number])[]> = {
  info: [["like", 6], ["thanks", 3], ["celebrate", 1]],
  event: [["like", 5], ["celebrate", 4], ["thanks", 1]],
  hr: [["thanks", 6], ["like", 4]],
  training: [["like", 6], ["thanks", 3], ["celebrate", 1]],
  urgent: [["thanks", 8], ["like", 2]],
  celebration: [["celebrate", 7], ["like", 3]],
};

/** Notified test accounts for recent announcements (links to /news/view/). */
const NOTIFY: [annId: string, userIds: string[]][] = [
  ["ann_12", [U.leila, U.yosra, U.rami, U.hichem]],
  ["ann_11", [U.ines, U.salma, U.rim, U.mourad]],
  ["ann_10", [U.yosra, U.hichem]],
  ["ann_08", [U.nadia, U.amira]],
  ["ann_07", [U.ines, U.yosra]],
];

export function buildAnnouncements(ctx: SeedCtx): void {
  const { db, rng } = ctx;
  for (const s of SPECS) {
    const ann: Announcement = {
      id: s.id,
      title: L(...s.title),
      body: L(...s.body),
      category: s.category,
      priority: s.important ? "important" : "normal",
      pinned: s.pinned ?? false,
      audience: s.audience,
      authorId: s.author,
      siteId: s.audience.sites !== "all" && s.audience.sites.length === 1 ? s.audience.sites[0]! : null,
      status: s.status,
      requireAck: s.requireAck ?? false,
      reads: {},
      acks: {},
      reactions: {},
      createdAt: s.published ? at(s.published[0], toHHmm(minutesOf(s.published[1]) - 40)) : at("2027-01-13", "17:20"),
    };
    if (s.scheduledFor) {
      ann.scheduledFor = s.scheduledFor;
      ann.createdAt = at("2027-01-14", "16:45");
    }
    if (s.expiresAt) ann.expiresAt = s.expiresAt;
    if (s.event) ann.event = s.event;
    if (s.published) {
      const [pubDate, pubTime] = s.published;
      ann.publishedAt = at(pubDate, pubTime);
      const age = diffDays(DEMO_TODAY, pubDate);
      const readShare = age === 0 ? 0.3 : age < 3 ? 0.55 : age < 10 ? 0.75 : 0.9;
      for (const u of recipients(db, s.audience)) {
        if (u.id === s.author) continue;
        // Test accounts keep recent posts unread so the demo shows the unread state.
        if (u.testAccountCode && age < 5) continue;
        if (!rng.chance(readShare)) continue;
        const d = addDays(pubDate, Math.min(age, rng.int(0, 3)));
        const fromMin = d === pubDate ? minutesOf(pubTime) + 5 : 7 * 60 + 30;
        const toMin = d === DEMO_TODAY ? NOW_MIN - 1 : 20 * 60;
        const readMin = rng.int(fromMin, Math.max(fromMin, toMin));
        ann.reads[u.id] = at(d, toHHmm(readMin));
        if (ann.requireAck && rng.chance(0.85)) ann.acks[u.id] = at(d, toHHmm(Math.min(readMin + rng.int(1, 5), d === DEMO_TODAY ? NOW_MIN - 1 : 23 * 60)));
        if (rng.chance(0.3)) ann.reactions[u.id] = rng.weighted(REACTIONS[s.category]);
      }
    }
    db.announcements[ann.id] = ann;
  }

  for (const [annId, userIds] of NOTIFY) {
    const ann = db.announcements[annId]!;
    const author = db.users[ann.authorId]!.fullName;
    for (const userId of userIds) {
      if (!inAudience(db, db.users[userId]!, ann.audience)) continue;
      const id = `ntf_${userId.slice(4)}_${annId.replace("_", "")}`;
      const urgent = ann.category === "urgent";
      db.notifications[id] = {
        id,
        userId,
        type: "announcement",
        title: { key: urgent ? "comms.notif.announcementUrgentTitle" : "comms.notif.announcementTitle", params: { author } },
        body: { key: "comms.notif.announcementBody", params: { title: ann.title } },
        link: `/news/view/?id=${annId}`,
        read: ann.reads[userId] !== undefined,
        at: ann.publishedAt!,
        severity: urgent ? "critical" : ann.priority === "important" ? "warning" : "info",
        dedupeKey: `ann:${annId}:${userId}`,
      };
    }
  }
}
