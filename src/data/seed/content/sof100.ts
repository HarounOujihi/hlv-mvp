// SOF-100 — Relation client & gestion des réclamations: full trilingual content (fr/en/ar).
import { T, type Trilingual, type TrilingualQuestion } from "./shared";

export const SOF_VIDEO_TRANSCRIPT: Trilingual = {
  fr: "Écouter, ce n'est pas attendre son tour pour parler. Regardez le client, laissez-le finir, reformulez ce que vous avez compris, puis seulement proposez une solution.",
  en: "Listening is not waiting for your turn to speak. Look at the guest, let them finish, rephrase what you understood, and only then offer a solution.",
  ar: "الإصغاء ليس انتظار دورك في الكلام. انظر إلى الحريف، ودعه يُكمل حديثه، وأعد صياغة ما فهمته، ثم اقترح حلًّا بعد ذلك فقط.",
};

export const SOF_ARTICLES: Record<"expectations" | "positive" | "method", Trilingual> = {
  expectations: {
    fr: `## Les attentes du client en hôtellerie

Un client d'hôtel n'achète pas seulement une chambre ou un repas : il achète une **expérience**. Ses attentes se répartissent en trois niveaux.

**Les attentes de base.** Propreté, sécurité, ponctualité, exactitude de la facture. Elles ne sont jamais remarquées quand elles sont satisfaites, mais provoquent immédiatement une insatisfaction lorsqu'elles manquent.

**Les attentes de performance.** Rapidité du check-in, qualité du petit-déjeuner, amabilité du personnel. Plus elles sont bien servies, plus la satisfaction augmente.

**Les attentes d'enchantement.** Le petit mot d'accueil personnalisé, le serveur qui se souvient du café préféré du client, la serviette pliée en forme de cygne. Le client ne les attend pas : ce sont elles qui créent la fidélité et les avis positifs.

### Ce que cela change pour vous
- Assurez d'abord les bases : un sourire ne compense pas une chambre sale.
- Observez et notez les préférences des clients réguliers.
- Chaque contact compte : le voiturier, la femme de chambre et le serveur construisent ensemble l'image de l'établissement.`,
    en: `## Guest expectations in hospitality

A hotel guest does not just buy a room or a meal: they buy an **experience**. Their expectations fall into three levels.

**Basic expectations.** Cleanliness, safety, punctuality, an accurate bill. Nobody notices them when they are met, but their absence causes immediate dissatisfaction.

**Performance expectations.** A fast check-in, a good breakfast, friendly staff. The better they are served, the higher the satisfaction.

**Delight expectations.** A personalised welcome note, the waiter who remembers the guest's favourite coffee, the towel folded into a swan. Guests do not expect them: they are what creates loyalty and positive reviews.

### What it means for you
- Secure the basics first: a smile does not make up for a dirty room.
- Observe and record the preferences of regular guests.
- Every contact counts: the valet, the housekeeper and the waiter build the hotel's image together.`,
    ar: `## انتظارات الحريف في قطاع الفندقة

لا يشتري حريف الفندق غرفة أو وجبة فحسب، بل يشتري **تجربة**. وتتوزّع انتظاراته على ثلاثة مستويات.

**الانتظارات الأساسية.** النظافة والأمان والدقة في المواعيد وصحة الفاتورة. لا ينتبه إليها أحد حين تتحقق، لكن غيابها يسبّب استياءً فوريًا.

**انتظارات الأداء.** سرعة تسجيل الوصول وجودة فطور الصباح ولطف العاملين. كلما أُحسنت خدمتها ارتفع الرضا.

**انتظارات الإبهار.** بطاقة ترحيب شخصية، والنادل الذي يتذكّر القهوة المفضلة للحريف، والمنشفة المطوية على شكل بجعة. لا يتوقعها الحريف، وهي التي تصنع الوفاء والتقييمات الإيجابية.

### ماذا يعني ذلك بالنسبة إليك
- احرص أولًا على الأساسيات: الابتسامة لا تعوّض غرفة غير نظيفة.
- لاحظ تفضيلات الحرفاء الدائمين وسجّلها.
- كل تواصل مهم: عون المرآب وعاملة الغرف والنادل يبنون معًا صورة المؤسسة.`,
  },
  positive: {
    fr: `## Le langage positif

Les mots que nous choisissons changent la perception du client, même quand la réponse est la même.

**Remplacer le négatif par le positif.**
- « Ce n'est pas possible avant 14 h » → « Votre chambre sera prête à partir de 14 h ; en attendant, la bagagerie et le bar de la piscine sont à votre disposition. »
- « Je ne sais pas » → « Je me renseigne et je reviens vers vous dans cinq minutes. »
- « Ce n'est pas mon service » → « Je vous mets en relation avec la personne qui pourra vous aider. »

**Éviter les mots qui inquiètent.** « Problème », « souci », « malheureusement », « pas de souci » répétés installent une ambiance négative. Préférez « situation », « demande », « avec plaisir ».

**Parler de ce que l'on peut faire.** Le client retient la solution proposée, pas la contrainte. Donnez toujours au moins une option.

**Adapter le registre.** Vouvoiement, nom du client quand on le connaît, phrases courtes. Au téléphone, le sourire s'entend : tenez-vous droit et souriez en parlant.

### Exercice
Reformulez trois phrases que vous utilisez souvent au travail en appliquant ces règles, puis comparez-les avec un collègue.`,
    en: `## Positive language

The words we choose change the guest's perception, even when the answer is the same.

**Replace negative with positive.**
- "It's not possible before 2 pm" → "Your room will be ready from 2 pm; meanwhile, the luggage room and the pool bar are at your disposal."
- "I don't know" → "I'll find out and come back to you within five minutes."
- "That's not my department" → "Let me put you in touch with the person who can help you."

**Avoid worrying words.** Repeating "problem", "issue", "unfortunately" creates a negative mood. Prefer "situation", "request", "with pleasure".

**Talk about what you can do.** Guests remember the solution offered, not the constraint. Always give at least one option.

**Adapt your register.** Polite forms, the guest's name when you know it, short sentences. On the phone a smile can be heard: sit up straight and smile while speaking.

### Exercise
Rephrase three sentences you often use at work by applying these rules, then compare them with a colleague.`,
    ar: `## اللغة الإيجابية

الكلمات التي نختارها تغيّر انطباع الحريف، حتى عندما يكون الجواب نفسه.

**استبدال السلبي بالإيجابي.**
- «لا يمكن ذلك قبل الساعة الثانية» ← «ستكون غرفتك جاهزة ابتداءً من الساعة الثانية؛ وفي الأثناء، غرفة الأمتعة ومشرب المسبح على ذمّتك.»
- «لا أعرف» ← «سأستفسر وأعود إليك في غضون خمس دقائق.»
- «هذه ليست مصلحتي» ← «سأربطك بالشخص الذي يمكنه مساعدتك.»

**تجنّب الكلمات المقلقة.** تكرار «مشكلة» و«للأسف» يخلق جوًا سلبيًا. فضّل «وضعية» و«طلب» و«بكل سرور».

**تحدّث عمّا يمكنك فعله.** يتذكّر الحريف الحلّ المقترح لا القيد. اقترح دائمًا خيارًا واحدًا على الأقل.

**تكييف أسلوب الخطاب.** صيغ الاحترام، واسم الحريف إن كنت تعرفه، وجمل قصيرة. وفي الهاتف تُسمع الابتسامة: اجلس مستقيمًا وابتسم وأنت تتكلم.

### تمرين
أعد صياغة ثلاث جمل تستعملها كثيرًا في العمل بتطبيق هذه القواعد، ثم قارنها مع زميل.`,
  },
  method: {
    fr: `## Traiter une réclamation en 5 étapes

Une réclamation bien traitée transforme souvent un client mécontent en client fidèle. Suivez toujours les mêmes étapes.

**1. Écouter sans interrompre.** Laissez le client exprimer son mécontentement jusqu'au bout. Regardez-le, hochez la tête, prenez des notes si nécessaire.

**2. Reformuler et montrer de l'empathie.** « Si je comprends bien, votre chambre n'était pas prête à votre arrivée après un long voyage. Je comprends tout à fait votre agacement. » L'empathie n'est pas un aveu de faute : c'est la reconnaissance d'un ressenti.

**3. S'excuser au nom de l'établissement.** Sans chercher de coupable devant le client, et sans critiquer un collègue.

**4. Proposer une solution concrète** avec un délai précis : changement de chambre, geste commercial validé par le responsable, intervention technique dans l'heure. Si la solution dépasse votre autorité, dites qui va s'en occuper et quand.

**5. Assurer le suivi.** Revenez vers le client pour vérifier que la solution lui convient, puis consignez la réclamation dans le registre pour éviter qu'elle se reproduise.

### Les pièges à éviter
Se justifier, couper la parole, promettre ce que l'on ne peut pas tenir, ou laisser le client sans nouvelles.`,
    en: `## Handling a complaint in 5 steps

A well-handled complaint often turns an unhappy guest into a loyal one. Always follow the same steps.

**1. Listen without interrupting.** Let the guest express their dissatisfaction fully. Look at them, nod, take notes if needed.

**2. Rephrase and show empathy.** "If I understand correctly, your room was not ready when you arrived after a long journey. I fully understand your frustration." Empathy is not an admission of fault: it acknowledges a feeling.

**3. Apologise on behalf of the hotel.** Without looking for someone to blame in front of the guest, and without criticising a colleague.

**4. Offer a concrete solution** with a precise timeframe: a room change, a goodwill gesture approved by the manager, a technician within the hour. If the solution is beyond your authority, say who will handle it and when.

**5. Follow up.** Come back to the guest to check the solution suits them, then record the complaint in the log so it does not happen again.

### Traps to avoid
Justifying yourself, interrupting, promising what you cannot deliver, or leaving the guest without news.`,
    ar: `## معالجة شكوى في 5 مراحل

كثيرًا ما تحوّل الشكوى المعالَجة جيدًا حريفًا غير راضٍ إلى حريف وفيّ. اتبع دائمًا المراحل نفسها.

**1. الإصغاء دون مقاطعة.** دع الحريف يعبّر عن استيائه حتى النهاية. انظر إليه، وأومئ برأسك، ودوّن ملاحظات عند الحاجة.

**2. إعادة الصياغة وإظهار التعاطف.** «إن فهمت جيدًا، لم تكن غرفتك جاهزة عند وصولك بعد سفر طويل. أتفهّم تمامًا انزعاجك.» التعاطف ليس اعترافًا بالخطأ، بل هو إقرار بالشعور.

**3. الاعتذار باسم المؤسسة.** دون البحث عن مذنب أمام الحريف، ودون انتقاد زميل.

**4. اقتراح حلّ ملموس** بأجل محدد: تغيير الغرفة، أو بادرة تجارية يوافق عليها المسؤول، أو تدخّل تقني في غضون ساعة. وإذا تجاوز الحل صلاحياتك، فأخبره بمن سيتكفّل بالأمر ومتى.

**5. ضمان المتابعة.** عد إلى الحريف للتأكد من أن الحل يناسبه، ثم سجّل الشكوى في الدفتر لتفادي تكرارها.

### أخطاء يجب تجنّبها
تبرير النفس، أو المقاطعة، أو الوعد بما لا يمكن الوفاء به، أو ترك الحريف دون أخبار.`,
  },
};

export const SOF_QUESTIONS: TrilingualQuestion[] = [
  {
    prompt: T("Quelle est la première étape du traitement d'une réclamation ?", "What is the first step in handling a complaint?", "ما هي المرحلة الأولى في معالجة الشكوى؟"),
    options: [T("Proposer une solution", "Offer a solution", "اقتراح حلّ"), T("Écouter sans interrompre", "Listen without interrupting", "الإصغاء دون مقاطعة"), T("Appeler le responsable", "Call the manager", "الاتصال بالمسؤول")],
    correct: [1],
    explanation: T("On écoute d'abord jusqu'au bout : le client doit se sentir entendu.", "Listen fully first: the guest must feel heard.", "نصغي أولًا حتى النهاية: يجب أن يشعر الحريف بأنه مسموع."),
  },
  {
    prompt: T("Montrer de l'empathie revient à reconnaître une faute de l'hôtel.", "Showing empathy means admitting the hotel is at fault.", "إظهار التعاطف يعني الاعتراف بخطأ الفندق."),
    options: [T("Vrai", "True", "صحيح"), T("Faux", "False", "خطأ")],
    correct: [1],
    explanation: T("L'empathie reconnaît un ressenti, pas une responsabilité.", "Empathy acknowledges a feeling, not liability.", "التعاطف إقرار بالشعور لا بالمسؤولية."),
  },
  {
    prompt: T("Quelle formulation est la plus positive ?", "Which wording is the most positive?", "أيّ صياغة هي الأكثر إيجابية؟"),
    options: [T("« Je ne sais pas. »", "\"I don't know.\"", "«لا أعرف.»"), T("« Ce n'est pas mon service. »", "\"That's not my department.\"", "«هذه ليست مصلحتي.»"), T("« Je me renseigne et je reviens vers vous. »", "\"I'll find out and come back to you.\"", "«سأستفسر وأعود إليك.»")],
    correct: [2],
    explanation: T("On parle de ce que l'on peut faire, avec un engagement clair.", "Talk about what you can do, with a clear commitment.", "نتحدث عمّا يمكننا فعله مع التزام واضح."),
  },
  {
    prompt: T("Quelles attentes, une fois satisfaites, passent inaperçues ?", "Which expectations go unnoticed once met?", "أيّ الانتظارات تمرّ دون انتباه حين تتحقق؟"),
    options: [T("Les attentes de base", "Basic expectations", "الانتظارات الأساسية"), T("Les attentes d'enchantement", "Delight expectations", "انتظارات الإبهار"), T("Les attentes de performance", "Performance expectations", "انتظارات الأداء")],
    correct: [0],
    explanation: T("Propreté, sécurité, exactitude : on ne les remarque que lorsqu'elles manquent.", "Cleanliness, safety, accuracy: noticed only when missing.", "النظافة والأمان والدقة: لا ننتبه إليها إلا عند غيابها."),
  },
  {
    prompt: T("Que faut-il faire après avoir appliqué la solution ? (plusieurs réponses)", "What should you do after applying the solution? (several answers)", "ماذا يجب فعله بعد تطبيق الحل؟ (عدة إجابات)"),
    options: [T("Vérifier auprès du client qu'elle lui convient", "Check with the guest that it suits them", "التأكد من الحريف أنه يناسبه"), T("Consigner la réclamation dans le registre", "Record the complaint in the log", "تسجيل الشكوى في الدفتر"), T("Ne plus en parler", "Never mention it again", "عدم الحديث عنها مجددًا")],
    correct: [0, 1],
    explanation: T("Le suivi et l'enregistrement évitent que la situation se reproduise.", "Follow-up and recording prevent it from happening again.", "المتابعة والتسجيل يمنعان تكرار الوضعية."),
  },
  {
    prompt: T("Face à un client mécontent, il faut expliquer tout de suite pourquoi ce n'est pas de votre faute.", "With an unhappy guest, you should immediately explain why it is not your fault.", "أمام حريف غير راضٍ، يجب أن تشرح فورًا لماذا ليس الأمر خطأك."),
    options: [T("Vrai", "True", "صحيح"), T("Faux", "False", "خطأ")],
    correct: [1],
    explanation: T("Se justifier fait partie des pièges à éviter.", "Justifying yourself is one of the traps to avoid.", "تبرير النفس من الأخطاء الواجب تجنّبها."),
  },
];
