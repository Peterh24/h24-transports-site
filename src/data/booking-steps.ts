/**
 * Les sept haltes d'une réservation, de la demande à la livraison.
 *
 * Source unique : affichée par `BookingTrip` sur la page Application, et
 * reprise telle quelle dans ses données structurées (`HowTo`). Chaque texte
 * reprend ce que le site dit déjà de la commande et de l'application (étapes
 * de commande, FAQ, flotte).
 */
export type BookingStep = {
  /** Nom court, sur la ligne des haltes. */
  short: string;
  kicker: string;
  title: string;
  text: string;
  tags: string[];
};

export const BOOKING_STEPS: BookingStep[] = [
  {
    short: "Demande",
    kicker: "En ligne, à toute heure",
    title: "Vous décrivez le transport.",
    text: "Adresses d'enlèvement et de livraison, matériel, créneau : la demande se remplit en ligne, sans créer de compte.",
    tags: ["Sans compte", "Carnet d'adresses", "24h/24"],
  },
  {
    short: "Véhicule",
    kicker: "La flotte",
    title: "Le bon format pour votre matériel.",
    text: "Quatre formats de véhicules, de 3 à 20 m³, avec hayon élévateur sur les 12-14 m³ et les 20 m³.",
    tags: ["3 m³", "6-8 m³", "12-14 m³", "20 m³"],
  },
  {
    short: "Devis",
    kicker: "Le prix avant de partir",
    title: "Vous recevez votre devis.",
    text: "Le devis vous est envoyé pour la course que vous avez décrite. Pas d'appel d'offres, pas d'aller-retour de mails.",
    tags: ["Devis", "Course dédiée"],
  },
  {
    short: "Confirmation",
    kicker: "Le dispatch",
    title: "Notre dispatch confirme la course.",
    text: "Un interlocuteur prend la course en main. Le dispatch reste joignable 24h/24 et 7j/7, par téléphone.",
    tags: ["Interlocuteur unique", "24h/24, 7j/7"],
  },
  {
    short: "Enlèvement",
    kicker: "Sur place, au créneau convenu",
    title: "Le matériel monte à bord.",
    text: "Le chauffeur charge le véhicule, dédié à votre seule course. Une signature peut être recueillie à l'enlèvement.",
    tags: ["Véhicule dédié", "Hayon", "Signature"],
  },
  {
    short: "Suivi",
    kicker: "En temps réel",
    title: "Vous suivez la course.",
    text: "Statuts, géolocalisation et heure d'arrivée estimée s'affichent dans l'application, de l'enlèvement à la livraison.",
    tags: ["Statuts", "Géolocalisation", "Heure d'arrivée"],
  },
  {
    short: "Livraison",
    kicker: "À destination",
    title: "Livré, signé, archivé.",
    text: "Le matériel est remis sur place, avec signature à la livraison. La facture est disponible et archivée dans l'application.",
    tags: ["Signature", "Facture archivée"],
  },
];
