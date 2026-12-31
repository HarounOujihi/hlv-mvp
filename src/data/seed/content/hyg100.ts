// HYG-100 — HACCP & hygiène alimentaire: full trilingual content (fr/en/ar).
import { T, type Trilingual, type TrilingualQuestion } from "./shared";

export const HYG_VIDEO_TRANSCRIPT: Trilingual = {
  fr: "Chaque année, des milliers d'intoxications alimentaires sont liées à de simples oublis : un frigo mal réglé, des mains mal lavées, une planche utilisée pour la viande crue puis pour la salade. Dans cette formation, vous allez apprendre à repérer ces risques et à les maîtriser avec la méthode HACCP.",
  en: "Every year, thousands of food poisoning cases come from simple oversights: a badly set fridge, poorly washed hands, a board used for raw meat and then for salad. In this course you will learn to spot these risks and control them with the HACCP method.",
  ar: "تُسجَّل كل سنة آلاف حالات التسمم الغذائي بسبب أخطاء بسيطة: ثلاجة غير مضبوطة، أو أيدٍ لم تُغسل جيدًا، أو لوح تقطيع استُعمل للحم النيء ثم للسلطة. ستتعلّم في هذا التكوين كيف تكتشف هذه المخاطر وتتحكّم فيها باتباع منهجية HACCP.",
};

export const HYG_ARTICLES: Record<"dangers" | "principles" | "cold" | "staff", Trilingual> = {
  dangers: {
    fr: `## Les dangers alimentaires

Un **danger** est tout agent capable de rendre un aliment nocif pour le consommateur. On distingue trois grandes familles.

**1. Les dangers biologiques.** Ce sont les bactéries (salmonelles, listeria, staphylocoques), les virus (norovirus, hépatite A) et les parasites. Ils sont responsables de la grande majorité des toxi-infections alimentaires collectives. Les bactéries se multiplient très vite entre **+10 °C et +63 °C** : c'est la « zone de danger ».

**2. Les dangers chimiques.** Résidus de produits de nettoyage mal rincés, pesticides, huiles de friture trop utilisées, ou encore allergènes non signalés. Les 14 allergènes majeurs (gluten, arachide, lait, œuf, poisson, crustacés…) doivent être identifiés pour chaque plat.

**3. Les dangers physiques.** Morceaux de verre, fragments de métal, cheveux, bijoux, échardes de bois. Ils proviennent souvent du matériel abîmé ou d'une tenue de travail incomplète.

### À retenir
- La contamination peut être **initiale** (matière première) ou **croisée** (passage d'un aliment ou d'une surface à un autre).
- La plupart des dangers se maîtrisent par la température, la propreté et l'organisation du travail.
- Signalez immédiatement tout produit suspect à votre responsable.`,
    en: `## Food hazards

A **hazard** is any agent that can make food harmful to the consumer. There are three main families.

**1. Biological hazards.** Bacteria (salmonella, listeria, staphylococci), viruses (norovirus, hepatitis A) and parasites. They cause the vast majority of foodborne outbreaks. Bacteria multiply very quickly between **+10 °C and +63 °C**: the "danger zone".

**2. Chemical hazards.** Poorly rinsed cleaning products, pesticides, overused frying oil, or undeclared allergens. The 14 major allergens (gluten, peanuts, milk, eggs, fish, shellfish…) must be identified for every dish.

**3. Physical hazards.** Pieces of glass, metal fragments, hair, jewellery, wood splinters. They often come from damaged equipment or incomplete work clothing.

### Key points
- Contamination can be **initial** (raw material) or **cross** (from one food or surface to another).
- Most hazards are controlled through temperature, cleanliness and work organisation.
- Report any suspicious product to your supervisor immediately.`,
    ar: `## المخاطر الغذائية

**الخطر** هو كل عامل قادر على جعل الغذاء مضرًّا بالمستهلك. ونميّز ثلاث عائلات كبرى.

**1. المخاطر البيولوجية.** وهي البكتيريا (السالمونيلا، الليستيريا، المكوّرات العنقودية) والفيروسات (النوروفيروس، التهاب الكبد أ) والطفيليات. وهي مسؤولة عن أغلب حالات التسمم الغذائي الجماعي. تتكاثر البكتيريا بسرعة كبيرة بين **10+ و63+ درجة مئوية**: إنها «منطقة الخطر».

**2. المخاطر الكيميائية.** بقايا مواد التنظيف غير المشطوفة جيدًا، والمبيدات، وزيت القلي المستعمل أكثر من اللازم، أو مسبّبات الحساسية غير المصرَّح بها. يجب تحديد مسبّبات الحساسية الأربعة عشر الرئيسية (الغلوتين، الفول السوداني، الحليب، البيض، السمك، القشريات…) لكل طبق.

**3. المخاطر الفيزيائية.** قطع الزجاج، شظايا المعادن، الشعر، الحليّ، شظايا الخشب. وغالبًا ما يكون مصدرها معدّات تالفة أو لباس عمل غير مكتمل.

### للتذكّر
- قد يكون التلوث **أوّليًا** (من المادة الأولية) أو **متقاطعًا** (من غذاء أو سطح إلى آخر).
- يمكن التحكم في أغلب المخاطر بالحرارة والنظافة وتنظيم العمل.
- أبلِغ مسؤولك فورًا عن أي منتج مشكوك فيه.`,
  },
  principles: {
    fr: `## Les 7 principes HACCP

HACCP signifie *Hazard Analysis Critical Control Point* : analyse des dangers et points critiques pour leur maîtrise. C'est une démarche préventive, reconnue au niveau international, qui s'appuie sur sept principes.

1. **Analyser les dangers** à chaque étape : réception, stockage, préparation, cuisson, refroidissement, service.
2. **Déterminer les points critiques (CCP)** : les étapes où un contrôle est indispensable pour éliminer ou réduire un danger (par exemple la cuisson du poulet).
3. **Fixer les limites critiques** : une valeur mesurable à respecter, comme une température à cœur d'au moins 75 °C.
4. **Mettre en place la surveillance** : qui mesure, comment, à quelle fréquence (thermomètre, fiche de relevé).
5. **Définir les actions correctives** : que faire si la limite n'est pas respectée (prolonger la cuisson, jeter le produit, prévenir le chef).
6. **Vérifier** que le système fonctionne : audits internes, analyses, revue des fiches.
7. **Documenter** : plans, procédures et enregistrements, conservés et disponibles en cas de contrôle.

### En pratique
Dans une cuisine d'hôtel, le plan HACCP tient souvent sur quelques pages affichées : diagramme de fabrication, tableau des CCP et fiches d'enregistrement. Chaque membre de l'équipe doit savoir lesquelles le concernent.`,
    en: `## The 7 HACCP principles

HACCP stands for *Hazard Analysis Critical Control Point*. It is a preventive, internationally recognised approach built on seven principles.

1. **Analyse hazards** at every step: receiving, storage, preparation, cooking, cooling, service.
2. **Determine critical control points (CCPs)**: steps where control is essential to eliminate or reduce a hazard (for example cooking chicken).
3. **Set critical limits**: a measurable value to respect, such as a core temperature of at least 75 °C.
4. **Establish monitoring**: who measures, how and how often (thermometer, record sheet).
5. **Define corrective actions**: what to do when the limit is not met (cook longer, discard the product, inform the chef).
6. **Verify** that the system works: internal audits, lab tests, review of records.
7. **Document**: plans, procedures and records, kept and available for inspections.

### In practice
In a hotel kitchen, the HACCP plan often fits on a few posted pages: a flow diagram, a CCP table and record sheets. Every team member must know which ones apply to them.`,
    ar: `## المبادئ السبعة لمنهجية HACCP

تعني HACCP «تحليل المخاطر ونقاط التحكم الحرجة». وهي منهجية وقائية معترف بها دوليًا تقوم على سبعة مبادئ.

1. **تحليل المخاطر** في كل مرحلة: الاستلام، التخزين، التحضير، الطهي، التبريد، التقديم.
2. **تحديد نقاط التحكم الحرجة**: المراحل التي تكون فيها المراقبة ضرورية لإزالة الخطر أو الحدّ منه (مثل طهي الدجاج).
3. **وضع الحدود الحرجة**: قيمة قابلة للقياس يجب احترامها، مثل حرارة داخلية لا تقلّ عن 75 درجة مئوية.
4. **إرساء المراقبة**: من يقيس، وكيف، وبأي وتيرة (ميزان حرارة، بطاقة تسجيل).
5. **تحديد الإجراءات التصحيحية**: ما العمل إذا لم يُحترم الحد (إطالة الطهي، إتلاف المنتج، إعلام رئيس الطهاة).
6. **التحقق** من أن النظام يعمل: تدقيق داخلي، تحاليل، مراجعة البطاقات.
7. **التوثيق**: الخطط والإجراءات والسجلات، تُحفظ وتكون متاحة عند المراقبة.

### عمليًا
في مطبخ الفندق، غالبًا ما تُختصر خطة HACCP في بضع صفحات معلّقة: مخطط التصنيع، وجدول نقاط التحكم الحرجة، وبطاقات التسجيل. ويجب على كل فرد في الفريق أن يعرف ما يخصّه منها.`,
  },
  cold: {
    fr: `## Températures et chaîne du froid

La température est l'outil principal pour freiner les bactéries. Quelques repères à connaître par cœur :

| Produit | Température |
|---|---|
| Produits surgelés | −18 °C ou moins |
| Viandes et poissons frais | 0 à +4 °C |
| Produits laitiers, plats préparés | 0 à +4 °C |
| Maintien au chaud | +63 °C minimum |

**Réception.** Contrôlez la température des livraisons avec un thermomètre sonde et refusez tout produit hors limite. Notez le relevé sur la fiche de réception.

**Stockage.** Rangez immédiatement les produits froids. Respectez la règle « premier entré, premier sorti » et filmez, étiquetez et datez chaque préparation.

**Refroidissement rapide.** Un plat cuisiné doit passer de +63 °C à moins de +10 °C en **moins de deux heures**, idéalement en cellule de refroidissement. Ne laissez jamais refroidir une marmite à température ambiante.

**Décongélation.** Toujours au réfrigérateur, jamais sur le plan de travail. Un produit décongelé ne se recongèle pas.

**Remise en température.** Portez rapidement le plat à +63 °C à cœur, une seule fois.`,
    en: `## Temperatures and the cold chain

Temperature is the main tool to slow bacteria down. Key figures to know by heart:

| Product | Temperature |
|---|---|
| Frozen products | −18 °C or below |
| Fresh meat and fish | 0 to +4 °C |
| Dairy products, prepared dishes | 0 to +4 °C |
| Hot holding | +63 °C minimum |

**Receiving.** Check delivery temperatures with a probe thermometer and refuse any product outside the limits. Write the reading on the receiving sheet.

**Storage.** Put cold products away immediately. Apply "first in, first out" and wrap, label and date every preparation.

**Rapid cooling.** A cooked dish must go from +63 °C to below +10 °C in **less than two hours**, ideally in a blast chiller. Never leave a pot to cool at room temperature.

**Thawing.** Always in the fridge, never on the worktop. A thawed product must not be refrozen.

**Reheating.** Bring the dish quickly to +63 °C at the core, only once.`,
    ar: `## درجات الحرارة وسلسلة التبريد

الحرارة هي الأداة الرئيسية لكبح البكتيريا. إليك بعض المعالم الواجب حفظها:

| المنتج | درجة الحرارة |
|---|---|
| المنتجات المجمَّدة | 18− درجة مئوية أو أقل |
| اللحوم والأسماك الطازجة | من 0 إلى 4+ درجات |
| مشتقات الحليب والأطباق الجاهزة | من 0 إلى 4+ درجات |
| الحفظ ساخنًا | 63+ درجة على الأقل |

**الاستلام.** راقب حرارة البضائع المسلَّمة بميزان حرارة ذي مسبار وارفض كل منتج خارج الحدود. سجّل القراءة في بطاقة الاستلام.

**التخزين.** رتّب المنتجات الباردة فورًا. طبّق قاعدة «ما يدخل أولًا يخرج أولًا»، وغلّف كل مستحضر وضع عليه بطاقة وتاريخًا.

**التبريد السريع.** يجب أن ينتقل الطبق المطبوخ من 63+ إلى أقل من 10+ درجات في **أقل من ساعتين**، ويُفضَّل في خلية تبريد سريع. لا تترك قِدرًا يبرد في حرارة الغرفة أبدًا.

**إذابة التجميد.** دائمًا داخل الثلاجة، وليس على طاولة العمل أبدًا. المنتج الذي أُذيب تجميده لا يُعاد تجميده.

**إعادة التسخين.** أوصِل الطبق بسرعة إلى 63+ درجة في قلبه، ومرة واحدة فقط.`,
  },
  staff: {
    fr: `## Hygiène du personnel et nettoyage

Le personnel est la première source de contamination en cuisine… et la première barrière contre elle.

**La tenue.** Veste propre changée chaque jour, pantalon de cuisine, chaussures de sécurité réservées au travail, coiffe couvrant entièrement les cheveux. Pas de bijoux ni de montre ; ongles courts et sans vernis.

**Le lavage des mains.** Au savon bactéricide, pendant au moins 30 secondes, puis séchage avec un essuie-mains à usage unique. Obligatoire à la prise de poste, après les toilettes, après avoir manipulé des produits crus, des déchets ou de l'argent, et après s'être mouché.

**L'état de santé.** Toute diarrhée, vomissement, fièvre ou plaie infectée doit être signalée au responsable avant de prendre son poste. Les coupures sont protégées par un pansement visible et un gant.

**Le plan de nettoyage.** Il précise pour chaque zone : quoi nettoyer, avec quel produit, à quelle dose, à quelle fréquence et qui le fait. On distingue le **nettoyage** (enlever les salissures) et la **désinfection** (éliminer les micro-organismes). Respectez toujours le temps de contact indiqué, puis rincez.

**Les déchets.** Poubelles à commande non manuelle, vidées et nettoyées au moins une fois par service.`,
    en: `## Staff hygiene and cleaning

Staff are the first source of contamination in a kitchen… and the first barrier against it.

**Clothing.** Clean jacket changed every day, kitchen trousers, safety shoes worn only at work, a hat covering all the hair. No jewellery or watch; short nails without polish.

**Hand washing.** With antibacterial soap for at least 30 seconds, then dry with a single-use towel. Mandatory when starting work, after using the toilet, after handling raw products, waste or money, and after blowing your nose.

**Health.** Any diarrhoea, vomiting, fever or infected wound must be reported to the supervisor before starting work. Cuts are covered with a visible plaster and a glove.

**Cleaning plan.** For each area it states what to clean, with which product, at what dose, how often and by whom. **Cleaning** (removing dirt) is different from **disinfection** (killing micro-organisms). Always respect the stated contact time, then rinse.

**Waste.** Bins with hands-free lids, emptied and cleaned at least once per service.`,
    ar: `## نظافة العاملين والتنظيف

العاملون هم المصدر الأول للتلوث في المطبخ… وهم أيضًا الحاجز الأول ضده.

**اللباس.** سترة نظيفة تُبدَّل يوميًا، وسروال مطبخ، وحذاء سلامة مخصَّص للعمل، وغطاء رأس يغطي الشعر بالكامل. لا حليّ ولا ساعة؛ أظافر قصيرة ودون طلاء.

**غسل اليدين.** بصابون مضاد للبكتيريا لمدة 30 ثانية على الأقل، ثم التجفيف بمنشفة تُستعمل مرة واحدة. وهو إلزامي عند بداية العمل، وبعد استعمال المرحاض، وبعد لمس المنتجات النيئة أو الفضلات أو النقود، وبعد تنظيف الأنف.

**الحالة الصحية.** يجب إعلام المسؤول بكل إسهال أو تقيّؤ أو حمّى أو جرح ملتهب قبل الالتحاق بالعمل. وتُغطّى الجروح بضمادة ظاهرة وقفّاز.

**خطة التنظيف.** تحدّد لكل منطقة: ماذا يُنظَّف، وبأي منتج، وبأي جرعة، وبأي وتيرة، ومن يقوم بذلك. ونميّز بين **التنظيف** (إزالة الأوساخ) و**التطهير** (القضاء على الكائنات الدقيقة). احترم دائمًا مدة التلامس المذكورة ثم اشطف.

**الفضلات.** حاويات تُفتح دون استعمال اليد، تُفرَّغ وتُنظَّف مرة على الأقل في كل خدمة.`,
  },
};

export const HYG_IN_PERSON: Trilingual = {
  fr: "Atelier en cuisine pédagogique : relevés de température à réception et en chambre froide, remplissage des fiches d'enregistrement, test de lavage des mains.",
  en: "Workshop in the training kitchen: temperature readings at receiving and in the cold room, filling in record sheets, hand-washing test.",
  ar: "ورشة في المطبخ البيداغوجي: قراءة درجات الحرارة عند الاستلام وفي غرفة التبريد، وتعمير بطاقات التسجيل، واختبار غسل اليدين.",
};

/** 10 real HACCP questions for the final quiz (passing score 70). */
export const HYG_QUESTIONS: TrilingualQuestion[] = [
  {
    prompt: T("Quelle est la « zone de danger » où les bactéries se multiplient le plus vite ?", "What is the \"danger zone\" where bacteria multiply fastest?", "ما هي «منطقة الخطر» التي تتكاثر فيها البكتيريا بأسرع ما يمكن؟"),
    options: [T("Entre 0 °C et +4 °C", "Between 0 °C and +4 °C", "بين 0 و4+ درجات"), T("Entre +10 °C et +63 °C", "Between +10 °C and +63 °C", "بين 10+ و63+ درجة"), T("Au-dessus de +75 °C", "Above +75 °C", "فوق 75+ درجة"), T("En dessous de −18 °C", "Below −18 °C", "تحت 18− درجة")],
    correct: [1],
    explanation: T("Entre +10 °C et +63 °C, les bactéries se multiplient rapidement : il faut y laisser les aliments le moins longtemps possible.", "Between +10 °C and +63 °C bacteria multiply quickly: food must spend as little time there as possible.", "بين 10+ و63+ درجة تتكاثر البكتيريا بسرعة، لذا يجب أن يبقى الغذاء فيها أقصر مدة ممكنة."),
  },
  {
    prompt: T("Que signifie l'acronyme HACCP ?", "What does HACCP stand for?", "ماذا يعني الاختصار HACCP؟"),
    options: [T("Analyse des dangers et points critiques pour leur maîtrise", "Hazard Analysis Critical Control Point", "تحليل المخاطر ونقاط التحكم الحرجة"), T("Hygiène alimentaire certifiée en cuisine professionnelle", "Hygiene Approved Certified Cooking Practice", "نظافة غذائية معتمدة في المطبخ المهني"), T("Contrôle annuel des cuisines par les pouvoirs publics", "Health Authority Control of Catering Premises", "مراقبة سنوية للمطابخ من السلط العمومية")],
    correct: [0],
    explanation: T("HACCP = Hazard Analysis Critical Control Point, une démarche préventive.", "HACCP = Hazard Analysis Critical Control Point, a preventive approach.", "HACCP تعني تحليل المخاطر ونقاط التحكم الحرجة، وهي منهجية وقائية."),
  },
  {
    prompt: T("À quelle température doit-on conserver la viande fraîche ?", "At what temperature should fresh meat be stored?", "في أي درجة حرارة يجب حفظ اللحم الطازج؟"),
    options: [T("0 à +4 °C", "0 to +4 °C", "من 0 إلى 4+ درجات"), T("+6 à +8 °C", "+6 to +8 °C", "من 6+ إلى 8+ درجات"), T("+10 à +12 °C", "+10 to +12 °C", "من 10+ إلى 12+ درجة")],
    correct: [0],
    explanation: T("Les viandes et poissons frais se conservent entre 0 et +4 °C.", "Fresh meat and fish are kept between 0 and +4 °C.", "تُحفظ اللحوم والأسماك الطازجة بين 0 و4+ درجات."),
  },
  {
    prompt: T("Un plat cuisiné doit passer de +63 °C à moins de +10 °C en combien de temps ?", "How fast must a cooked dish go from +63 °C to below +10 °C?", "في كم من الوقت يجب أن ينتقل طبق مطبوخ من 63+ إلى أقل من 10+ درجات؟"),
    options: [T("Moins de 2 heures", "Less than 2 hours", "أقل من ساعتين"), T("Moins de 6 heures", "Less than 6 hours", "أقل من 6 ساعات"), T("Une nuit à température ambiante", "Overnight at room temperature", "ليلة كاملة في حرارة الغرفة")],
    correct: [0],
    explanation: T("Le refroidissement rapide (moins de 2 h) limite la multiplication bactérienne.", "Rapid cooling (under 2 h) limits bacterial growth.", "التبريد السريع (أقل من ساعتين) يحدّ من تكاثر البكتيريا."),
  },
  {
    prompt: T("Un produit décongelé peut être recongelé s'il n'a pas été ouvert.", "A thawed product can be refrozen if it has not been opened.", "يمكن إعادة تجميد منتج أُذيب تجميده إذا لم يُفتح."),
    options: [T("Vrai", "True", "صحيح"), T("Faux", "False", "خطأ")],
    correct: [1],
    explanation: T("Un produit décongelé ne se recongèle jamais, qu'il soit ouvert ou non.", "A thawed product is never refrozen, opened or not.", "المنتج الذي أُذيب تجميده لا يُعاد تجميده أبدًا، سواء فُتح أم لا."),
  },
  {
    prompt: T("Lesquels sont des dangers physiques ? (plusieurs réponses)", "Which are physical hazards? (several answers)", "أيّها مخاطر فيزيائية؟ (عدة إجابات)"),
    options: [T("Un morceau de verre", "A piece of glass", "قطعة زجاج"), T("Des salmonelles", "Salmonella", "السالمونيلا"), T("Un cheveu", "A hair", "شعرة"), T("Un résidu de détergent", "Detergent residue", "بقايا منظِّف")],
    correct: [0, 2],
    explanation: T("Verre et cheveux sont physiques ; les salmonelles sont biologiques et le détergent chimique.", "Glass and hair are physical; salmonella is biological and detergent is chemical.", "الزجاج والشعر مخاطر فيزيائية؛ السالمونيلا بيولوجية والمنظِّف كيميائي."),
  },
  {
    prompt: T("Combien de temps minimum doit durer un lavage des mains ?", "What is the minimum duration of hand washing?", "ما هي المدة الدنيا لغسل اليدين؟"),
    options: [T("5 secondes", "5 seconds", "5 ثوانٍ"), T("30 secondes", "30 seconds", "30 ثانية"), T("3 minutes", "3 minutes", "3 دقائق")],
    correct: [1],
    explanation: T("30 secondes au savon bactéricide, puis séchage à usage unique.", "30 seconds with antibacterial soap, then single-use drying.", "30 ثانية بصابون مضاد للبكتيريا ثم التجفيف بمنشفة تُستعمل مرة واحدة."),
  },
  {
    prompt: T("Qu'est-ce qu'un point critique pour la maîtrise (CCP) ?", "What is a critical control point (CCP)?", "ما هي نقطة التحكم الحرجة؟"),
    options: [T("Une étape où un contrôle est indispensable pour maîtriser un danger", "A step where control is essential to manage a hazard", "مرحلة تكون فيها المراقبة ضرورية للتحكم في خطر"), T("Un endroit de la cuisine interdit au public", "An area of the kitchen closed to the public", "مكان في المطبخ ممنوع على العموم"), T("Le contrôle annuel d'un inspecteur", "An inspector's annual visit", "زيارة المراقب السنوية")],
    correct: [0],
    explanation: T("Un CCP est une étape où une mesure de maîtrise est essentielle (ex. cuisson).", "A CCP is a step where a control measure is essential (e.g. cooking).", "نقطة التحكم الحرجة مرحلة يكون فيها إجراء التحكم أساسيًا (مثل الطهي)."),
  },
  {
    prompt: T("Où doit-on décongeler un produit ?", "Where should a product be thawed?", "أين يجب إذابة تجميد منتج؟"),
    options: [T("Sur le plan de travail", "On the worktop", "على طاولة العمل"), T("Au réfrigérateur", "In the fridge", "داخل الثلاجة"), T("Dans l'eau chaude", "In hot water", "في الماء الساخن")],
    correct: [1],
    explanation: T("La décongélation se fait au réfrigérateur pour rester hors de la zone de danger.", "Thawing is done in the fridge to stay out of the danger zone.", "تتم إذابة التجميد في الثلاجة للبقاء خارج منطقة الخطر."),
  },
  {
    prompt: T("Quelle température minimale pour le maintien au chaud ?", "What is the minimum hot-holding temperature?", "ما هي الحرارة الدنيا للحفظ ساخنًا؟"),
    options: [T("+45 °C", "+45 °C", "45+ درجة"), T("+55 °C", "+55 °C", "55+ درجة"), T("+63 °C", "+63 °C", "63+ درجة")],
    correct: [2],
    explanation: T("Le maintien au chaud se fait à +63 °C minimum.", "Hot holding is at +63 °C minimum.", "يكون الحفظ ساخنًا في 63+ درجة على الأقل."),
  },
];
