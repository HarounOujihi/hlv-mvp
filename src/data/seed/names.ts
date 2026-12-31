// Curated fictitious Tunisian names (no real persons) and street names.

export const FIRST_NAMES_M = [
  "Ahmed", "Mohamed", "Ali", "Youssef", "Omar", "Hamza", "Bilel", "Aymen", "Wassim", "Skander",
  "Anis", "Fares", "Nizar", "Slim", "Tarek", "Hatem", "Riadh", "Kais", "Moez", "Chokri",
  "Mounir", "Sofiene", "Haythem", "Zied", "Marouane", "Iheb", "Seifeddine", "Amine", "Achraf", "Rayen",
  "Firas", "Malek", "Oussama", "Ghassen", "Nabil", "Lassaad", "Habib", "Adel", "Jalel", "Bechir",
] as const;

export const FIRST_NAMES_F = [
  "Asma", "Mariem", "Sarra", "Rania", "Khaoula", "Imen", "Amal", "Hela", "Nour", "Emna",
  "Wafa", "Sonia", "Dorra", "Chaima", "Yasmine", "Nesrine", "Fatma", "Houda", "Rim", "Siwar",
  "Ons", "Mouna", "Hanen", "Rahma", "Syrine", "Ameni", "Olfa", "Samia", "Najet", "Faten",
  "Latifa", "Zeineb", "Ines", "Manel", "Henda", "Lobna", "Raoudha", "Meriem", "Eya", "Abir",
] as const;

export const LAST_NAMES = [
  "Ben Ali", "Ben Ammar", "Trabelsi", "Gharbi", "Jlassi", "Mejri", "Ayari", "Hammami", "Saidi", "Dridi",
  "Ferchichi", "Bouazizi", "Mansouri", "Khemiri", "Chaouch", "Belhadj", "Ben Romdhane", "Zouari", "Sassi", "Hamdi",
  "Ouali", "Baccouche", "Kefi", "Ghannouchi", "Ben Youssef", "Mabrouk", "Rekik", "Toumi", "Ben Hassine", "Karray",
  "Gharsalli", "Mzoughi", "Chebbi", "Bouslama", "Ben Amor", "Dhaouadi", "Labidi", "Mathlouthi", "Hadded", "Jaziri",
  "Ben Salem", "Khalfallah", "Abidi", "Mahjoub", "Arfaoui", "Selmi", "Ben Mansour", "Laabidi", "Nasri", "Ghodbane",
  "Riahi", "Ben Othman", "Fourati", "Masmoudi", "Sghaier", "Brahmi", "Chakroun", "Zribi", "Ben Khelifa", "Oueslati",
] as const;

export const STREETS: Record<"HM" | "SS" | "NB", readonly string[]> = {
  HM: ["Avenue Habib Bourguiba", "Rue de la Médina", "Avenue de la République", "Rue Ali Belhouane", "Route de Yasmine", "Rue des Jasmins", "Avenue Mohamed V"],
  SS: ["Boulevard du 14 Janvier", "Avenue Léopold Senghor", "Rue de Monastir", "Avenue Taïeb Mhiri", "Route de la Corniche", "Rue Ibn Khaldoun", "Boulevard Yahia Ibn Omar"],
  NB: ["Avenue Farhat Hached", "Rue de Tunis", "Avenue Habib Thameur", "Rue des Potiers"],
};

export const CITY_OF: Record<"HM" | "SS" | "NB", string> = { HM: "Hammamet", SS: "Sousse", NB: "Nabeul" };

export const AVATAR_COLORS = [
  "#2563eb", "#0891b2", "#059669", "#65a30d", "#d97706", "#dc2626", "#db2777", "#9333ea", "#4f46e5", "#0d9488",
] as const;
