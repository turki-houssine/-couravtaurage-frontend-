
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
  }
 