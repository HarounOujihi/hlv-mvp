// FR-only quiz question banks for courses without full translations.
import type { FrQuestion } from "./shared";

const VF = ["Vrai", "Faux"];

export const QUESTION_BANKS: Record<string, FrQuestion[]> = {
  hot101: [
    ["De quel côté sert-on une assiette dressée en cuisine ?", ["Par la gauche", "Par la droite", "Par l'arrière"], [1], "Le service à l'assiette se fait par la droite du client."],
    ["Où se place le couteau lors du dressage ?", ["À gauche de l'assiette", "À droite, lame vers l'assiette", "Au-dessus de l'assiette"], [1], "Le couteau est à droite, lame tournée vers l'assiette."],
    ["Qui est responsable d'un rang de plusieurs tables ?", ["Le commis", "Le chef de rang", "Le sommelier"], [1], "Le chef de rang gère son rang et encadre le commis."],
    ["On peut débarrasser une assiette dès qu'un convive a terminé, même si les autres mangent encore.", VF, [1], "On attend que tous les convives aient terminé."],
    ["Quels éléments font partie de la mise en place ? (plusieurs réponses)", ["Le nappage", "Le briefing", "L'encaissement"], [0, 1], "L'encaissement intervient en fin de repas, pas avant le service."],
    ["Pourquoi noter la position de chaque convive sur le bon ?", ["Pour calculer le pourboire", "Pour servir sans redemander qui a commandé quoi", "Pour la cuisine uniquement"], [1], "Le numéro de place évite de questionner les clients au moment du service."],
  ],
  hot201: [
    ["Que vérifie-t-on en priorité lors d'un check-in ?", ["La réservation et l'identité du client", "La météo", "Le menu du soir"], [0], "La réservation et la pièce d'identité sont contrôlées en premier."],
    ["Que signifie « no-show » ?", ["Un client qui ne se présente pas", "Une chambre hors service", "Un départ anticipé"], [0], "Un no-show est un client réservé qui ne vient pas."],
    ["Le surbooking consiste à vendre plus de chambres que la capacité disponible.", VF, [0], "C'est une pratique de gestion du risque de no-show."],
    ["Quel indicateur mesure le taux d'occupation ?", ["Chambres occupées / chambres disponibles", "Chiffre d'affaires / clients", "Nuitées / employés"], [0], "Taux d'occupation = chambres occupées ÷ chambres disponibles."],
    ["Que fait-on en cas de réclamation à la réception ? (plusieurs réponses)", ["Écouter le client", "Proposer une solution", "Renvoyer le client vers le site web"], [0, 1], "On écoute puis on propose une solution concrète."],
    ["Que désigne le RevPAR ?", ["Le revenu par chambre disponible", "Le prix moyen du petit-déjeuner", "Le nombre de réservations"], [0], "RevPAR = chiffre d'affaires hébergement ÷ chambres disponibles."],
  ],
  hot210: [
    ["Dans quel ordre nettoie-t-on une chambre ?", ["Du plus propre au plus sale", "Du plus sale au plus propre", "Peu importe"], [0], "On commence par les zones propres pour ne pas transporter les salissures."],
    ["Que signifie le statut « chambre en recouche » ?", ["Client en séjour, chambre à rafraîchir", "Chambre libérée", "Chambre hors service"], [0], "La recouche concerne une chambre occupée par un client qui reste."],
    ["La gouvernante contrôle les chambres avant leur remise en vente.", VF, [0], "Le contrôle final est une mission clé de la gouvernante."],
    ["Quel document suit l'état des chambres en temps réel ?", ["Le rapport gouvernante", "La carte du restaurant", "Le planning des congés"], [0], "Le rapport gouvernante est échangé avec la réception."],
    ["Que fait-on d'un objet oublié par un client ?", ["On le garde", "On l'enregistre aux objets trouvés", "On le jette"], [1], "Tout objet est enregistré et conservé selon la procédure."],
    ["Quels produits ne doit-on jamais mélanger ? (plusieurs réponses)", ["Javel", "Détartrant acide", "Eau claire"], [0, 1], "Le mélange javel + acide dégage un gaz toxique."],
  ],
  cui101: [
    ["Que signifie « tailler en brunoise » ?", ["En petits dés de 2 à 3 mm", "En fines lanières", "En gros cubes"], [0], "La brunoise est une taille en petits dés réguliers."],
    ["Quelle est la base d'une sauce béchamel ?", ["Roux blanc et lait", "Roux brun et fond", "Jaunes d'œufs et beurre"], [0], "Béchamel = roux blanc mouillé au lait."],
    ["Un fond blanc se prépare à partir d'os préalablement colorés au four.", VF, [1], "Les os sont colorés pour un fond brun, pas pour un fond blanc."],
    ["Quelle température à cœur pour une volaille ?", ["55 °C", "65 °C", "75 °C"], [2], "La volaille doit atteindre 75 °C à cœur."],
    ["Que comprend une fiche technique ? (plusieurs réponses)", ["Les ingrédients et grammages", "Les étapes de réalisation", "Le salaire du cuisinier"], [0, 1], "La fiche technique décrit la recette et son coût, pas les salaires."],
    ["Que signifie « blanchir » un légume ?", ["Le plonger brièvement dans l'eau bouillante", "Le peler", "Le faire mariner"], [0], "Blanchir = cuisson rapide à l'eau bouillante puis refroidissement."],
  ],
  cui150: [
    ["Quelle pâte est utilisée pour les éclairs ?", ["Pâte à choux", "Pâte feuilletée", "Pâte sablée"], [0], "Les éclairs sont réalisés en pâte à choux."],
    ["Combien de tours simples comporte un feuilletage classique ?", ["2", "6", "10"], [1], "Le feuilletage classique comporte 6 tours simples."],
    ["Une crème pâtissière doit bouillir pour être bien cuite.", VF, [0], "Elle doit bouillir 1 à 2 minutes pour cuire l'amidon."],
    ["À quelle température tempère-t-on un chocolat noir (travail) ?", ["20 °C", "31-32 °C", "45 °C"], [1], "Le chocolat noir se travaille autour de 31-32 °C."],
    ["Quels ingrédients composent une meringue française ? (plusieurs réponses)", ["Blancs d'œufs", "Sucre", "Farine"], [0, 1], "Meringue française = blancs montés + sucre."],
    ["Pourquoi peser plutôt que mesurer en volume en pâtisserie ?", ["Pour la précision", "Par habitude", "Pour aller plus vite"], [0], "La pâtisserie est une science exacte : on pèse."],
  ],
  lng110: [
    ["Comment dit-on « réservation » en anglais ?", ["Booking", "Bill", "Desk"], [0], "« Booking » ou « reservation »."],
    ["Quelle formule est la plus polie pour demander un nom ?", ["What's your name?", "May I have your name, please?", "Name?"], [1], "« May I have your name, please? » est la formule professionnelle."],
    ["« Check-out time » désigne l'heure de départ.", VF, [0], "Le check-out est le départ du client."],
    ["Comment traduire « l'addition, s'il vous plaît » ?", ["The bill, please", "The note, please", "The count, please"], [0], "En anglais britannique : « The bill, please »."],
    ["Quelles phrases conviennent pour s'excuser ? (plusieurs réponses)", ["I do apologise for the inconvenience", "I'm sorry for the delay", "Not my problem"], [0, 1], "On s'excuse poliment sans rejeter la faute."],
    ["Que signifie « fully booked » ?", ["Complet", "Ouvert", "Réservé à moitié"], [0], "« Fully booked » = complet."],
  ],
  lng120: [
    ["Quelle formule ouvre un courriel professionnel ?", ["Madame, Monsieur,", "Salut,", "Coucou,"], [0], "« Madame, Monsieur, » est la formule neutre."],
    ["On vouvoie un client sauf s'il propose lui-même le tutoiement.", VF, [0], "Le vouvoiement est la règle en relation client."],
    ["Quel verbe convient : « Je vous ___ votre chambre » ?", ["montre", "montrerai", "montrais"], [1], "Le futur exprime une action à venir : « je vous montrerai »."],
    ["Que signifie « un arrhes » dans une réservation ?", ["Une somme versée d'avance", "Une réduction", "Une pénalité"], [0], "Les arrhes sont un acompte versé d'avance."],
    ["Quelles expressions conviennent au téléphone ? (plusieurs réponses)", ["Ne quittez pas, je vous prie", "Je vous passe le service concerné", "Rappelez plus tard"], [0, 1], "On accompagne le client, on ne le renvoie pas."],
    ["Quelle formule conclut un courriel ?", ["Veuillez agréer mes salutations distinguées", "Bisous", "À plus"], [0], "Formule de politesse standard."],
  ],
  lng130: [
    ["Comment dit-on « bonjour » en allemand (formel) ?", ["Guten Tag", "Tschüss", "Danke"], [0], "« Guten Tag » est la salutation formelle."],
    ["« Das Zimmer » signifie « la chambre ».", VF, [0], "Das Zimmer = la chambre."],
    ["Comment dit-on « la clé » ?", ["der Schlüssel", "die Rechnung", "das Frühstück"], [0], "der Schlüssel = la clé."],
    ["Que signifie « Frühstück » ?", ["Petit-déjeuner", "Dîner", "Piscine"], [0], "Frühstück = petit-déjeuner."],
    ["Quelles formules sont polies ? (plusieurs réponses)", ["Bitte schön", "Vielen Dank", "Weg da"], [0, 1], "« Bitte schön » et « Vielen Dank » sont polies."],
    ["Comment demander « Puis-je vous aider ? »", ["Kann ich Ihnen helfen?", "Wo ist das?", "Wie viel?"], [0], "Formule d'accueil standard."],
  ],
  bur100: [
    ["Quelle formule additionne une plage de cellules ?", ["=SOMME(A1:A10)", "=MOYENNE(A1:A10)", "=NB(A1:A10)"], [0], "SOMME additionne les valeurs de la plage."],
    ["Que fait le symbole $ dans $A$1 ?", ["Il fige la référence", "Il formate en devise", "Il supprime la cellule"], [0], "Le $ rend la référence absolue."],
    ["Un tableau croisé dynamique permet de synthétiser des données.", VF, [0], "C'est l'outil de synthèse par excellence."],
    ["Quelle fonction cherche une valeur dans une colonne ?", ["RECHERCHEV", "CONCAT", "ARRONDI"], [0], "RECHERCHEV (ou RECHERCHEX) recherche une valeur."],
    ["Quels éléments améliorent la lisibilité d'un tableau ? (plusieurs réponses)", ["Une ligne d'en-tête figée", "Une mise en forme conditionnelle", "Des cellules fusionnées partout"], [0, 1], "Les cellules fusionnées compliquent le tri et les filtres."],
    ["Que renvoie =SI(B2>=10;\"Admis\";\"Ajourné\") si B2 vaut 12 ?", ["Admis", "Ajourné", "Erreur"], [0], "12 ≥ 10 : la condition est vraie."],
  ],
  mgt200: [
    ["Quel style de management associe l'équipe aux décisions ?", ["Participatif", "Directif", "Laisser-faire"], [0], "Le style participatif implique l'équipe."],
    ["Un entretien annuel sert uniquement à parler du salaire.", VF, [1], "Il porte sur le bilan, les objectifs et le développement."],
    ["Que signifie un objectif SMART ?", ["Spécifique, Mesurable, Atteignable, Réaliste, Temporel", "Simple, Moderne, Agile, Rapide, Total", "Aucun sens particulier"], [0], "SMART décrit un objectif bien formulé."],
    ["Comment réagir à un conflit entre deux collaborateurs ?", ["Les recevoir et faciliter le dialogue", "Ignorer le conflit", "Sanctionner les deux"], [0], "Le manager facilite la résolution."],
    ["Quels éléments rendent un briefing efficace ? (plusieurs réponses)", ["Court et structuré", "Des consignes claires", "Une heure de monologue"], [0, 1], "Un briefing est court, clair et participatif."],
    ["La délégation consiste à confier une mission avec l'autorité nécessaire.", VF, [0], "Déléguer = confier mission + moyens + autorité."],
  ],
};
