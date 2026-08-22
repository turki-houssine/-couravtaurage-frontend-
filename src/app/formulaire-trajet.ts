export interface FormulaireTrajet {
    trajetId?: number | null;   // présent uniquement en mode MODIFICATION (absent = création)
    villeDepart: string;
    villeArrivee: string;
    dateDepart: string;   // format datetime-local : "2026-08-25T14:30"
    prixParPlace: number | null;
    placesDisponibles: number | null;
    description: string;
  }
  