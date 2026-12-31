// Catalog metadata (14 courses): titles, descriptions, objectives and audiences in fr/en/ar.
import type { Course, CourseStatus, LocalizedText, Modality } from "@/domain/types";
import { L, SITE_HM, SITE_SS } from "../ctx";

export interface CourseSpec {
  key: string; // id suffix, e.g. hyg100
  code: string;
  categoryId: string;
  activity: Course["activity"];
  modality: Modality;
  level: Course["level"];
  hours: number;
  priceTnd: number;
  status: CourseStatus;
  siteIds: string[];
  templateId: string;
  title: LocalizedText;
  description: LocalizedText;
  objectives: LocalizedText[];
  audience: LocalizedText;
  prerequisites?: LocalizedText;
  /** FR module titles with lesson specs "type:title[#contentKey]" (types: v p a q as l ip). Empty = custom builder. */
  modules: [string, string[]][];
}

const BOTH = [SITE_HM, SITE_SS];

export const COURSE_SPECS: CourseSpec[] = [
  {
    key: "hot101", code: "HOT-101", categoryId: "cat_hot", activity: "formation_pro", modality: "presentiel", level: "debutant", hours: 60, priceTnd: 1200,
    status: "published", siteIds: BOTH, templateId: "ct_training",
    title: L("Service en salle — fondamentaux", "Restaurant service — fundamentals", "خدمة القاعة — الأساسيات"),
    description: L(
      "Les gestes et les codes du service en restaurant : mise en place, accueil, prise de commande, techniques de service et relation client.",
      "Restaurant service skills and etiquette: set-up, welcoming guests, taking orders, service techniques and guest relations.",
      "مهارات خدمة المطاعم وأعرافها: التحضير والاستقبال وأخذ الطلبات وتقنيات الخدمة والعلاقة مع الحريف.",
    ),
    objectives: [
      L("Réaliser une mise en place complète de la salle", "Carry out a full dining-room set-up", "إنجاز تحضير كامل لقاعة المطعم"),
      L("Accueillir, conseiller et prendre une commande", "Welcome guests, advise them and take an order", "استقبال الحريف وإرشاده وأخذ طلبه"),
      L("Maîtriser le service à l'assiette et le débarrassage", "Master plated service and clearing", "إتقان الخدمة بالصحن ورفع الأواني"),
    ],
    audience: L("Débutants et reconversions vers la restauration", "Beginners and career changers into restaurants", "المبتدئون والراغبون في التحوّل المهني نحو المطاعم"),
    modules: [
      ["Le métier de serveur", ["a:Le rôle du serveur en salle#role", "v:Présentation et tenue professionnelle", "a:La brigade de salle#brigade", "ip:Visite du restaurant d'application"]],
      ["La mise en place", ["a:La mise en place de la salle#miseEnPlace", "v:Dresser une table", "p:Check-list de service", "q:Quiz — mise en place"]],
      ["Le service", ["a:Les différents types de service#serviceTypes", "v:Porter les assiettes", "ip:Atelier service à l'assiette"]],
      ["Relation client et encaissement", ["a:Accueillir et prendre la commande#order", "as:Étude de cas : un client mécontent", "q:Quiz final — service en salle"]],
    ],
  },
  {
    key: "hot201", code: "HOT-201", categoryId: "cat_hot", activity: "formation_pro", modality: "hybride", level: "intermediaire", hours: 80, priceTnd: 1500,
    status: "published", siteIds: BOTH, templateId: "ct_training",
    title: L("Réception & front office", "Reception & front office", "الاستقبال والمكتب الأمامي"),
    description: L(
      "Gérer l'accueil, les réservations, les arrivées et départs et les indicateurs clés de la réception d'un hôtel.",
      "Manage welcome, reservations, arrivals and departures, and the key indicators of a hotel front desk.",
      "إدارة الاستقبال والحجوزات والوصول والمغادرة والمؤشرات الرئيسية لمكتب الاستقبال في الفندق.",
    ),
    objectives: [
      L("Réaliser un check-in et un check-out conformes", "Perform compliant check-ins and check-outs", "إجراء عمليات تسجيل الوصول والمغادرة وفق القواعد"),
      L("Gérer les réservations et le planning des chambres", "Handle reservations and the room plan", "إدارة الحجوزات ومخطط الغرف"),
      L("Lire les indicateurs d'occupation et de revenu", "Read occupancy and revenue indicators", "قراءة مؤشرات الإشغال والمداخيل"),
    ],
    audience: L("Réceptionnistes et agents d'accueil", "Receptionists and front-desk agents", "موظفو الاستقبال وأعوان الاستقبال"),
    prerequisites: L("Notions d'anglais professionnel", "Basic professional English", "أساسيات الإنجليزية المهنية"),
    modules: [
      ["L'accueil à la réception", ["a:Les missions du réceptionniste", "v:Accueillir un client à l'arrivée", "a:La tenue et la posture", "q:Quiz — accueil"]],
      ["Les réservations", ["a:Les canaux de réservation", "a:Le planning des chambres", "p:Guide des procédures de réservation", "as:Exercice : traiter une demande de groupe"]],
      ["Check-in et check-out", ["v:Réaliser un check-in", "a:Le check-out et l'encaissement", "ip:Mise en situation au comptoir", "q:Quiz — check-in / check-out"]],
      ["Outils et indicateurs", ["a:Le logiciel hôtelier (PMS)", "a:Taux d'occupation, prix moyen, RevPAR", "l:Classe virtuelle : questions-réponses"]],
      ["Situations délicates", ["a:Gérer une réclamation à la réception", "a:Le surbooking", "q:Quiz final — front office"]],
    ],
  },
  {
    key: "hot210", code: "HOT-210", categoryId: "cat_hot", activity: "formation_pro", modality: "presentiel", level: "intermediaire", hours: 40, priceTnd: 800,
    status: "published", siteIds: [SITE_HM], templateId: "ct_training",
    title: L("Gouvernante d'étage", "Floor housekeeper", "مشرفة الطوابق"),
    description: L(
      "Organiser le service des étages, contrôler la qualité des chambres et piloter l'équipe de femmes et valets de chambre.",
      "Organise housekeeping, check room quality and lead the room attendant team.",
      "تنظيم خدمة الطوابق ومراقبة جودة الغرف وقيادة فريق عمّال الغرف.",
    ),
    objectives: [
      L("Contrôler une chambre avant remise en vente", "Inspect a room before it is released for sale", "مراقبة غرفة قبل إعادة عرضها للبيع"),
      L("Organiser le planning et les produits d'entretien", "Organise schedules and cleaning supplies", "تنظيم جدول العمل ومواد التنظيف"),
      L("Communiquer avec la réception via le rapport gouvernante", "Communicate with reception through the housekeeping report", "التواصل مع الاستقبال عبر تقرير الإشراف"),
    ],
    audience: L("Femmes et valets de chambre expérimentés", "Experienced room attendants", "عمّال الغرف ذوو الخبرة"),
    modules: [
      ["Le service des étages", ["a:Le rôle de la gouvernante", "a:Les statuts des chambres", "v:Faire un lit en 3 minutes"]],
      ["Nettoyage et contrôle", ["a:Le nettoyage d'une chambre en recouche", "p:Check-list de contrôle des chambres", "ip:Atelier en chambre témoin"]],
      ["Organisation", ["a:Le rapport gouvernante", "a:Gérer les produits et le linge", "q:Quiz — gouvernante d'étage"]],
    ],
  },
  {
    key: "cui101", code: "CUI-101", categoryId: "cat_cui", activity: "formation_pro", modality: "presentiel", level: "debutant", hours: 120, priceTnd: 2400,
    status: "published", siteIds: [SITE_HM], templateId: "ct_training",
    title: L("Cuisine de base", "Basic cooking", "أساسيات الطبخ"),
    description: L(
      "Les techniques fondamentales de la cuisine professionnelle : tailles, fonds et sauces, cuissons, garnitures et fiches techniques.",
      "Core professional cooking techniques: knife cuts, stocks and sauces, cooking methods, side dishes and recipe cards.",
      "التقنيات الأساسية للطبخ المهني: التقطيع والمرق والصلصات وطرق الطهي والمرافقات والبطاقات الفنية.",
    ),
    objectives: [
      L("Maîtriser les tailles et les cuissons de base", "Master basic cuts and cooking methods", "إتقان طرق التقطيع والطهي الأساسية"),
      L("Réaliser les fonds et sauces mères", "Prepare stocks and mother sauces", "تحضير المرق والصلصات الأم"),
      L("Suivre et chiffrer une fiche technique", "Follow and cost a recipe card", "اتباع بطاقة فنية وحساب كلفتها"),
    ],
    audience: L("Futurs commis de cuisine", "Future kitchen assistants", "مساعدو الطبخ المستقبليون"),
    modules: [
      ["Les bases", ["a:Organisation de la brigade de cuisine", "a:Le matériel et les couteaux", "v:Les tailles de légumes"]],
      ["Hygiène en cuisine", ["p:Mémo hygiène en cuisine", "a:Marche en avant et zones de travail", "q:Quiz — hygiène et organisation"]],
      ["Fonds et sauces", ["a:Les fonds blancs et bruns", "v:Réaliser un roux", "ip:Atelier sauces mères"]],
      ["Cuissons", ["a:Les modes de cuisson", "a:Températures à cœur", "ip:Atelier cuisson des viandes", "q:Quiz — cuissons"]],
      ["Légumes et garnitures", ["a:Blanchir, glacer, sauter", "ip:Atelier garnitures"]],
      ["Production", ["a:La fiche technique", "as:Exercice : chiffrer une recette", "ip:Service au restaurant d'application", "a:Bilan de formation", "q:Quiz final — cuisine de base"]],
    ],
  },
  {
    key: "cui150", code: "CUI-150", categoryId: "cat_cui", activity: "formation_pro", modality: "presentiel", level: "intermediaire", hours: 80, priceTnd: 1600,
    status: "published", siteIds: BOTH, templateId: "ct_training",
    title: L("Pâtisserie", "Pastry", "الحلويات"),
    description: L(
      "Pâtes de base, crèmes, chocolat et entremets pour la pâtisserie de restaurant et de buffet.",
      "Basic doughs, creams, chocolate and entremets for restaurant and buffet pastry.",
      "العجائن الأساسية والكريمات والشوكولاتة والحلويات الطبقية لمطاعم الفنادق والبوفيهات.",
    ),
    objectives: [
      L("Réaliser les pâtes de base (choux, feuilletée, sablée)", "Make basic doughs (choux, puff, shortcrust)", "تحضير العجائن الأساسية (الشو، المورّقة، الرملية)"),
      L("Préparer les crèmes classiques", "Prepare classic creams", "تحضير الكريمات الكلاسيكية"),
      L("Tempérer le chocolat et monter un entremets", "Temper chocolate and assemble an entremets", "تلطيف الشوكولاتة وتركيب حلوى طبقية"),
    ],
    audience: L("Commis et cuisiniers souhaitant se spécialiser", "Kitchen staff wishing to specialise", "عمّال المطبخ الراغبون في التخصّص"),
    prerequisites: L("CUI-101 ou expérience équivalente", "CUI-101 or equivalent experience", "CUI-101 أو خبرة مماثلة"),
    modules: [
      ["Les bases de la pâtisserie", ["a:Peser, tamiser, crémer", "a:Les ingrédients de base", "v:Monter des blancs"]],
      ["Les pâtes", ["a:La pâte à choux", "a:La pâte feuilletée", "ip:Atelier pâtes de base", "q:Quiz — pâtes"]],
      ["Les crèmes", ["a:Crème pâtissière et crème anglaise", "ip:Atelier crèmes"]],
      ["Chocolat et finitions", ["a:Le tempérage du chocolat", "ip:Atelier entremets", "q:Quiz final — pâtisserie"]],
    ],
  },
  {
    key: "hyg100", code: "HYG-100", categoryId: "cat_hyg", activity: "formation_pro", modality: "hybride", level: "debutant", hours: 14, priceTnd: 350,
    status: "published", siteIds: BOTH, templateId: "ct_training",
    title: L("HACCP & hygiène alimentaire", "HACCP & food hygiene", "منهجية HACCP والنظافة الغذائية"),
    description: L(
      "Identifier les dangers alimentaires et appliquer la méthode HACCP au quotidien : températures, chaîne du froid, hygiène du personnel et nettoyage.",
      "Identify food hazards and apply HACCP daily: temperatures, cold chain, staff hygiene and cleaning.",
      "التعرّف على المخاطر الغذائية وتطبيق منهجية HACCP يوميًا: درجات الحرارة وسلسلة التبريد ونظافة العاملين والتنظيف.",
    ),
    objectives: [
      L("Identifier les dangers biologiques, chimiques et physiques", "Identify biological, chemical and physical hazards", "تحديد المخاطر البيولوجية والكيميائية والفيزيائية"),
      L("Appliquer les 7 principes HACCP", "Apply the 7 HACCP principles", "تطبيق المبادئ السبعة لمنهجية HACCP"),
      L("Respecter les températures et la chaîne du froid", "Respect temperatures and the cold chain", "احترام درجات الحرارة وسلسلة التبريد"),
    ],
    audience: L("Tout personnel manipulant des denrées alimentaires", "All staff handling food", "كل العاملين الذين يتعاملون مع المواد الغذائية"),
    modules: [],
  },
  {
    key: "sec110", code: "SEC-110", categoryId: "cat_hyg", activity: "formation_pro", modality: "presentiel", level: "debutant", hours: 12, priceTnd: 300,
    status: "published", siteIds: BOTH, templateId: "ct_participation",
    title: L("Sécurité incendie & premiers secours", "Fire safety & first aid", "السلامة من الحرائق والإسعافات الأولية"),
    description: L(
      "Prévenir l'incendie, utiliser un extincteur, organiser l'évacuation et pratiquer les gestes de premiers secours.",
      "Prevent fires, use an extinguisher, organise evacuation and practise first-aid actions.",
      "الوقاية من الحرائق واستعمال جهاز الإطفاء وتنظيم الإخلاء وممارسة حركات الإسعافات الأولية.",
    ),
    objectives: [
      L("Utiliser l'extincteur adapté au type de feu", "Use the right extinguisher for the type of fire", "استعمال جهاز الإطفاء المناسب لنوع الحريق"),
      L("Participer à une évacuation", "Take part in an evacuation", "المشاركة في عملية إخلاء"),
      L("Protéger, alerter et secourir", "Protect, alert and help", "الحماية والإبلاغ والإسعاف"),
    ],
    audience: L("Tout le personnel des établissements", "All hotel and restaurant staff", "جميع العاملين في المؤسسات"),
    modules: [
      ["Sécurité incendie", ["a:Le triangle du feu", "v:Utiliser un extincteur", "ip:Exercice d'évacuation"]],
      ["Premiers secours", ["a:Protéger, alerter, secourir", "ip:Atelier gestes de premiers secours"]],
    ],
  },
  {
    key: "lng110", code: "LNG-110", categoryId: "cat_lng", activity: "formation_pro", modality: "hybride", level: "intermediaire", hours: 48, priceTnd: 900,
    status: "published", siteIds: BOTH, templateId: "ct_training",
    title: L("Anglais professionnel hôtellerie", "Professional English for hospitality", "الإنجليزية المهنية للفندقة"),
    description: L(
      "Accueillir, renseigner et servir une clientèle anglophone à la réception, au restaurant et au téléphone.",
      "Welcome, inform and serve English-speaking guests at reception, in the restaurant and on the phone.",
      "استقبال الحرفاء الناطقين بالإنجليزية وإرشادهم وخدمتهم في الاستقبال والمطعم وعبر الهاتف.",
    ),
    objectives: [
      L("Accueillir et renseigner un client en anglais", "Welcome and inform a guest in English", "استقبال حريف وإرشاده بالإنجليزية"),
      L("Prendre une réservation par téléphone", "Take a booking over the phone", "أخذ حجز عبر الهاتف"),
      L("Traiter une réclamation avec politesse", "Handle a complaint politely", "معالجة شكوى بلباقة"),
    ],
    audience: L("Personnel en contact avec la clientèle", "Guest-facing staff", "العاملون في اتصال مباشر مع الحرفاء"),
    prerequisites: L("Niveau A2 en anglais", "A2 level in English", "مستوى A2 في الإنجليزية"),
    modules: [
      ["Accueillir les clients", ["a:Saluer et se présenter", "v:À la réception", "a:Épeler les noms et les nombres", "q:Quiz — accueil"]],
      ["Les réservations", ["a:Prendre une réservation au téléphone", "l:Pratique en direct : appels", "a:Dates, heures et prix", "q:Quiz — réservations"]],
      ["L'anglais au restaurant", ["a:Prendre une commande", "v:Décrire les plats", "a:Gérer les allergies", "q:Quiz — restaurant"]],
      ["Résoudre les problèmes", ["a:Traiter une réclamation avec politesse", "as:Jeu de rôle : un client mécontent", "l:Pratique en direct : réclamations", "q:Quiz final — anglais hôtelier"]],
    ],
  },
  {
    key: "lng120", code: "LNG-120", categoryId: "cat_lng", activity: "formation_pro", modality: "distanciel", level: "intermediaire", hours: 40, priceTnd: 750,
    status: "published", siteIds: [SITE_SS], templateId: "ct_training",
    title: L("Français professionnel", "Professional French", "الفرنسية المهنية"),
    description: L(
      "Communiquer à l'oral et à l'écrit en français dans un contexte hôtelier et touristique.",
      "Communicate orally and in writing in French in a hotel and tourism context.",
      "التواصل شفويًا وكتابيًا بالفرنسية في سياق الفندقة والسياحة.",
    ),
    objectives: [
      L("Adapter son registre de langue au client", "Adapt language register to the guest", "تكييف مستوى اللغة حسب الحريف"),
      L("Accueillir un appel téléphonique", "Answer a phone call professionally", "الرد على مكالمة هاتفية بمهنية"),
      L("Rédiger un courriel professionnel", "Write a professional e-mail", "تحرير رسالة إلكترونية مهنية"),
    ],
    audience: L("Personnel d'accueil et administratif", "Front-desk and administrative staff", "أعوان الاستقبال والإداريون"),
    modules: [
      ["Communication orale", ["a:Se présenter en contexte professionnel", "v:Le vouvoiement et les registres", "q:Quiz — communication orale"]],
      ["Le téléphone", ["a:Accueillir un appel", "l:Classe virtuelle : simulations d'appels", "q:Quiz — téléphone"]],
      ["L'écrit professionnel", ["a:Rédiger un courriel", "a:Formules de politesse", "as:Exercice : répondre à une demande"]],
      ["Vocabulaire du tourisme", ["a:Le vocabulaire de l'hôtel", "l:Classe virtuelle : bilan", "q:Quiz final — français professionnel"]],
    ],
  },
  {
    key: "lng130", code: "LNG-130", categoryId: "cat_lng", activity: "formation_pro", modality: "hybride", level: "debutant", hours: 40, priceTnd: 750,
    status: "published", siteIds: [SITE_SS], templateId: "ct_training",
    title: L("Allemand — accueil touristique", "German — tourist welcome", "الألمانية — الاستقبال السياحي"),
    description: L(
      "Les bases de l'allemand pour accueillir et renseigner la clientèle germanophone.",
      "German basics to welcome and inform German-speaking guests.",
      "أساسيات الألمانية لاستقبال الحرفاء الناطقين بها وإرشادهم.",
    ),
    objectives: [
      L("Saluer et accueillir en allemand", "Greet and welcome guests in German", "التحية والاستقبال بالألمانية"),
      L("Présenter la chambre et les services", "Present the room and services", "تقديم الغرفة والخدمات"),
      L("Renseigner sur la région", "Give information about the region", "تقديم معلومات عن الجهة"),
    ],
    audience: L("Personnel en contact avec la clientèle", "Guest-facing staff", "العاملون في اتصال مباشر مع الحرفاء"),
    modules: [
      ["Premiers mots", ["a:Saluer et accueillir", "v:La prononciation", "a:Les nombres et l'heure", "q:Quiz — premiers mots"]],
      ["À l'hôtel", ["a:La chambre et les services", "l:Pratique en direct : check-in", "as:Exercice : dialogue à la réception"]],
      ["Au restaurant et en excursion", ["a:Le petit-déjeuner et le restaurant", "a:Renseigner sur la région", "q:Quiz final — allemand"]],
    ],
  },
  {
    key: "bur100", code: "BUR-100", categoryId: "cat_bur", activity: "formation_pro", modality: "distanciel", level: "debutant", hours: 21, priceTnd: 450,
    status: "published", siteIds: BOTH, templateId: "ct_training",
    title: L("Excel pour la gestion", "Excel for management", "برنامج Excel للتصرّف"),
    description: L(
      "Construire des tableaux de suivi, utiliser les formules essentielles et analyser des données avec les tableaux croisés dynamiques.",
      "Build tracking sheets, use essential formulas and analyse data with pivot tables.",
      "بناء جداول متابعة واستعمال الصيغ الأساسية وتحليل البيانات بالجداول المحورية.",
    ),
    objectives: [
      L("Saisir et mettre en forme un tableau", "Enter and format a table", "إدخال جدول وتنسيقه"),
      L("Utiliser SOMME, SI et RECHERCHEV", "Use SUM, IF and VLOOKUP", "استعمال الدوال SUM وIF وVLOOKUP"),
      L("Créer un tableau croisé dynamique", "Create a pivot table", "إنشاء جدول محوري"),
    ],
    audience: L("Personnel administratif et encadrement", "Administrative staff and supervisors", "الإداريون والإطارات"),
    modules: [
      ["Prise en main", ["v:L'interface d'Excel", "a:Saisir et mettre en forme", "p:Guide Excel", "q:Quiz — prise en main"]],
      ["Les formules", ["a:Formules et références", "a:Fonctions SI et RECHERCHEV", "as:Exercice : tableau de suivi des stocks"]],
      ["Analyser", ["a:Trier et filtrer", "v:Les tableaux croisés dynamiques", "q:Quiz final — Excel"]],
    ],
  },
  {
    key: "mgt200", code: "MGT-200", categoryId: "cat_mgt", activity: "formation_pro", modality: "presentiel", level: "avance", hours: 28, priceTnd: 1100,
    status: "published", siteIds: BOTH, templateId: "ct_training",
    title: L("Management d'équipe en hôtellerie", "Team management in hospitality", "إدارة الفرق في قطاع الفندقة"),
    description: L(
      "Animer, organiser et motiver une équipe opérationnelle, conduire un briefing et gérer les conflits.",
      "Lead, organise and motivate an operational team, run a briefing and manage conflicts.",
      "تنشيط فريق عمل ميداني وتنظيمه وتحفيزه، وإدارة الإحاطة اليومية والتعامل مع النزاعات.",
    ),
    objectives: [
      L("Adapter son style de management", "Adapt your management style", "تكييف أسلوب الإدارة"),
      L("Conduire un briefing efficace", "Run an effective briefing", "إدارة إحاطة يومية ناجعة"),
      L("Prévenir et gérer les conflits", "Prevent and manage conflicts", "الوقاية من النزاعات وإدارتها"),
    ],
    audience: L("Chefs d'équipe, chefs de rang, gouvernantes", "Team leaders, head waiters, housekeepers", "رؤساء الفرق ورؤساء الصفوف ومشرفات الطوابق"),
    prerequisites: L("Expérience d'encadrement souhaitée", "Supervisory experience preferred", "يُستحسن وجود خبرة في التأطير"),
    modules: [
      ["Le rôle du manager", ["a:Manager en hôtellerie", "a:Les styles de management"]],
      ["Animer l'équipe", ["a:Le briefing quotidien", "ip:Atelier : conduire un briefing", "a:Motiver et reconnaître"]],
      ["Organiser", ["a:Planning et polyvalence", "as:Exercice : construire un planning"]],
      ["Gérer les situations difficiles", ["a:Prévenir et gérer les conflits", "ip:Jeux de rôle", "q:Quiz final — management"]],
    ],
  },
  {
    key: "sof100", code: "SOF-100", categoryId: "cat_sof", activity: "formation_pro", modality: "hybride", level: "debutant", hours: 14, priceTnd: 380,
    status: "published", siteIds: BOTH, templateId: "ct_training",
    title: L("Relation client & gestion des réclamations", "Customer relations & complaint handling", "العلاقة مع الحرفاء ومعالجة الشكاوى"),
    description: L(
      "Comprendre les attentes des clients, adopter un langage positif et traiter une réclamation en cinq étapes.",
      "Understand guest expectations, use positive language and handle a complaint in five steps.",
      "فهم انتظارات الحرفاء واعتماد لغة إيجابية ومعالجة الشكوى في خمس مراحل.",
    ),
    objectives: [
      L("Identifier les niveaux d'attente du client", "Identify the levels of guest expectations", "تحديد مستويات انتظارات الحريف"),
      L("Utiliser un langage positif", "Use positive language", "استعمال لغة إيجابية"),
      L("Traiter une réclamation de bout en bout", "Handle a complaint end to end", "معالجة شكوى من البداية إلى النهاية"),
    ],
    audience: L("Tout personnel en contact avec la clientèle", "All guest-facing staff", "كل العاملين في اتصال مع الحرفاء"),
    modules: [],
  },
  {
    key: "evt100", code: "EVT-100", categoryId: "cat_hot", activity: "formation_pro", modality: "presentiel", level: "intermediaire", hours: 35, priceTnd: 900,
    status: "draft", siteIds: [SITE_HM], templateId: "ct_participation",
    title: L("Organisation d'événements", "Event organisation", "تنظيم التظاهرات"),
    description: L(
      "Concevoir, budgéter et coordonner un événement : séminaire, mariage, cocktail ou soirée de gala.",
      "Design, budget and coordinate an event: seminar, wedding, cocktail or gala evening.",
      "تصميم تظاهرة وإعداد ميزانيتها وتنسيقها: ندوة أو حفل زفاف أو حفل استقبال أو سهرة.",
    ),
    objectives: [
      L("Rédiger un cahier des charges événementiel", "Write an event brief", "تحرير كرّاس شروط لتظاهرة"),
      L("Construire un budget et un rétroplanning", "Build a budget and a reverse schedule", "إعداد ميزانية وجدول زمني عكسي"),
      L("Coordonner les prestataires le jour J", "Coordinate suppliers on the day", "تنسيق المزوّدين يوم التظاهرة"),
    ],
    audience: L("Équipes événementiel et banquets", "Events and banqueting teams", "فرق التظاهرات والمآدب"),
    modules: [
      ["Concevoir un événement", ["a:Le cahier des charges", "a:Budget et rétroplanning"]],
      ["Le jour J", ["a:Coordination des prestataires", "ip:Atelier : organiser un cocktail"]],
    ],
  },
];
