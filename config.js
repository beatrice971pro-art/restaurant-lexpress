/* ============================================================
   CONFIGURATION — Restaurant L'Express
   C'est le SEUL fichier à modifier pour mettre le site en ligne.
   ============================================================ */
window.LEXPRESS = {

  /* 1) Base de données Supabase (gratuite) — voir le mode opératoire (gardé à part), étape 1.
        Tant que ces deux lignes sont vides, tout fonctionne en « mode démo »
        (les données restent dans le navigateur de cet ordinateur). */
  supabaseUrl: "https://oyrheihunysjkfgtisle.supabase.co",          // ex : "https://abcdefgh.supabase.co"
  supabaseKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im95cmhlaWh1bnlzamtmZ3Rpc2xlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMjgyMDYsImV4cCI6MjExMjYwNDIwNn0.Ep2RmxtHUTrb2zoauZB_YF_QFx5ARuJZycIbFJLWm3Q",          // la clé « anon public » (elle peut être publique)
  schema: "lexpress",       // l'espace du restaurant dans le projet Supabase « sites-clients » (ne pas changer)

  /* 2) Informations du restaurant (affichées sur le site et les documents) */
  nom: "Restaurant L'Express",
  slogan: "Depuis 1984, c'est la qualité au meilleur prix",
  accueil: "Vous qui venez comme client, nous vous recevons comme ami !!!",
  adresse: "21 résidence Vitaline Boisneuf",
  repere: "En face de la Place de la Mairie",   // point de repère affiché après l'adresse (laisser vide si inutile)
  ville: "97110 Pointe-à-Pitre",
  telephone: "0590 91 25 08",
  whatsapp: "0690 48 94 43",   // numéro WhatsApp pour commander / réserver (vide = boutons masqués)
  email: "contact@restaurant-lexpress97110.fr",
  facebook: "Restaurant L'Express",
  facebookUrl: "",          // ex : "https://www.facebook.com/..." (laisser vide si inconnu)

  /* Carte Google Maps sur la page « Nous trouver » (true = affichée) */
  carteGoogle: true,

  /* Jours et horaires d'ouverture */
  jours: "Du lundi au samedi",
  horaires: "8h – 16h",

  /* Heures proposées pour réserver une table — à ajuster */
  creneauxReservation: ["08:00", "08:15", "08:30", "08:45", "09:00", "09:15", "09:30", "09:45", "10:00", "10:15", "10:30", "10:45", "11:00", "11:15", "11:30", "11:45", "12:00"],

  /* Heures proposées pour retirer une commande à emporter — à ajuster */
  creneaux: ["11:30", "11:45", "12:00", "12:15", "12:30", "12:45", "13:00", "13:15", "13:30", "13:45", "14:00"],

  /* Prix par défaut des nouveaux menus */
  prixDefaut: [
    { prix_menu: "18,00 €", prix_sp: "15,00 €", prix_ep: "13,00 €" },
    { prix_menu: "18,00 €", prix_sp: "15,00 €", prix_ep: "13,00 €" },
    { prix_menu: "19,00 €", prix_sp: "16,00 €", prix_ep: "14,00 €" }
  ],
  enfantDefaut: { compo: "Steack haché / Frites / Haricots verts", sp: "8,00 €", ae: "7,00 €" }
};
