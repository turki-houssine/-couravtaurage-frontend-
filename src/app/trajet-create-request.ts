
import { StatutTrajet } from "./statut-trajet";

export interface TrajetCreateRequest {
    villeDepart: string;
    latDepart?: number;
    lngDepart?: number;
    villeArrivee: string;
    latArrivee?: number;
    lngArrivee?: number;
    dateDepart: string;
    dateArrivee: string;
    prixParPlace: number;
    placesDisponibles: number;
    statut:StatutTrajet;
    description: string;
    conducteurId: number;
    vehiculeId: number;
    femmesUniquement?: boolean;          // 👩 réservé aux femmes
    repetitionJours?: number[];          // 🔁 1 = lundi … 7 = dimanche
    repetitionSemaines?: number;
    lieuRendezVous?: string;             // 📍 lieu de rendez-vous précis
    latRendezVous?: number;
    lngRendezVous?: number;
    peageParPassager?: number;           // 🛣️ péage par passager (DT)
    etudiant?: boolean;                  // 🎓 trajet étudiants
    bagage?: 'PETIT' | 'MOYEN' | 'GRAND'; // 🧳 taille de bagage acceptée
    climatisation?: boolean;
    musique?: boolean;
    animaux?: boolean;
    arrets?: string[];                   // 📍 arrêts intermédiaires
    evenementId?: number;                // 🎉 événement desservi
  }
 