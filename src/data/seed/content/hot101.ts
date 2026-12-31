// HOT-101 — Service en salle: real French article content.

export const HOT_ARTICLES: Record<"role" | "brigade" | "miseEnPlace" | "serviceTypes" | "order", string> = {
  role: `## Le rôle du serveur en salle

Le serveur est le lien entre la cuisine et le client. Pendant tout le repas, il représente l'établissement : sa tenue, sa posture et sa façon de parler comptent autant que la qualité des plats.

Ses missions principales sont les suivantes :
- **préparer la salle** avant le service (mise en place, vérification de la propreté, réapprovisionnement des consoles) ;
- **accueillir et installer** les clients, présenter la carte et les suggestions du jour ;
- **conseiller** sur les plats et les boissons, signaler les allergènes ;
- **prendre la commande** et la transmettre clairement à la cuisine ;
- **servir** les plats et les boissons selon les règles de l'établissement ;
- **débarrasser**, présenter l'addition et raccompagner le client.

Un bon serveur observe en permanence sa zone, appelée *rang* : il anticipe un verre vide, une serviette tombée ou un client qui cherche du regard. Il travaille en équipe avec le chef de rang et le commis, et communique avec la cuisine sans jamais élever la voix en salle.

Les qualités recherchées : sens de l'accueil, discrétion, mémoire, résistance physique et capacité à rester calme dans le coup de feu.`,
  brigade: `## La brigade de salle

Dans un restaurant traditionnel, le personnel de salle est organisé en **brigade**, avec une hiérarchie claire.

- **Le directeur de restaurant** gère l'ensemble du service, le personnel, les plannings et la relation avec la cuisine.
- **Le maître d'hôtel** accueille les clients, attribue les tables, prend souvent les commandes et supervise le déroulement du service.
- **Le chef de rang** est responsable d'un *rang* de plusieurs tables. Il conseille les clients, réalise les découpes et flambages devant eux et encadre le commis.
- **Le commis de salle** assiste le chef de rang : il fait la navette avec la cuisine, débarrasse et participe à la mise en place.
- **Le sommelier** conseille les vins et les boissons et assure leur service.
- **Le barman** prépare les boissons au bar.

Dans un hôtel ou une petite structure, ces fonctions sont souvent regroupées : un même serveur peut accueillir, prendre la commande et servir. Il est néanmoins utile de connaître la brigade complète pour comprendre qui fait quoi, à qui s'adresser et comment évoluer dans le métier, du poste de commis jusqu'à celui de maître d'hôtel.`,
  miseEnPlace: `## La mise en place de la salle

La mise en place regroupe toutes les tâches réalisées **avant l'arrivée des clients**. Un service réussi commence toujours par une mise en place soignée.

**1. Le contrôle de la salle.** Vérifier la propreté du sol, des chaises et des tables, la lumière, la température et la musique d'ambiance.

**2. Le nappage.** Poser le molleton puis la nappe, pli central dirigé vers l'entrée, retombée égale de chaque côté. Changer immédiatement toute nappe tachée.

**3. Le dressage des couverts.** L'assiette de présentation est placée à deux centimètres du bord de la table. La fourchette se pose à gauche, le couteau à droite, lame tournée vers l'assiette, et la cuillère à droite du couteau. Les verres sont alignés en haut à droite, du plus grand au plus petit.

**4. Les consoles.** Préparer les réserves de couverts, de serviettes, de pain, de condiments et de carafes d'eau pour éviter les allers-retours pendant le service.

**5. Le briefing.** Avant l'ouverture, l'équipe se réunit quelques minutes : plats du jour, produits manquants, réservations importantes, clients allergiques, répartition des rangs.

Une mise en place incomplète se paie toujours pendant le coup de feu : prenez le temps de la vérifier à l'aide de la check-list.`,
  serviceTypes: `## Les différents types de service

Chaque établissement choisit un ou plusieurs types de service selon son standing et sa clientèle.

**Le service à l'assiette.** Les plats sont dressés en cuisine et servis directement devant le client, par la droite. C'est le plus courant aujourd'hui : rapide, régulier, il met en valeur le travail du chef.

**Le service au plat (à la française).** Le serveur présente le plat au client par la gauche et le laisse se servir lui-même. Il est rare, réservé à certains banquets.

**Le service à l'anglaise.** Le serveur sert lui-même le client à partir du plat, par la gauche, à l'aide d'une pince (cuillère et fourchette). Il demande de la dextérité et de l'entraînement.

**Le service au guéridon (à la russe).** Les plats sont présentés puis découpés, flambés ou dressés sur une petite table roulante devant le client. C'est un service spectaculaire, typique de la restauration gastronomique.

**Le buffet.** Les clients se servent eux-mêmes ; le personnel réapprovisionne, conseille, débarrasse et sert les boissons. Très répandu en hôtellerie pour le petit-déjeuner et les séminaires.

Quelle que soit la méthode, une règle reste commune : on débarrasse par la droite et seulement lorsque tous les convives de la table ont terminé.`,
  order: `## Accueillir et prendre la commande

**L'accueil.** Saluez le client dans les secondes qui suivent son arrivée, même si vous êtes occupé : un regard et un sourire suffisent pour qu'il se sente attendu. Vérifiez la réservation, proposez de prendre les manteaux et accompagnez les clients jusqu'à la table en marchant légèrement devant eux.

**La présentation de la carte.** Présentez la carte ouverte, en commençant par les dames ou les invités. Annoncez les suggestions du jour et proposez un apéritif ou une boisson fraîche.

**La prise de commande.** Placez-vous à la droite du client, légèrement en retrait. Notez la commande sur le bon ou la tablette en indiquant le numéro de table et la position de chaque convive, ce qui évite de demander « qui a pris le poisson ? » au moment du service. Demandez la cuisson des viandes et signalez systématiquement les allergies.

**La reformulation.** Relisez la commande pour confirmer, puis transmettez-la immédiatement à la cuisine.

**Les ventes additionnelles.** Proposer une entrée à partager, un vin adapté au plat ou un dessert maison n'est pas forcer la vente : c'est conseiller. Restez sincère et à l'écoute des envies du client.`,
};
