// 👇 AJOUTÉ — filtres de la carte interactive
export interface FiltresTrajet {
    dateMin?: string | null;   // ex: '2026-10-20T00:00:00'
    dateMax?: string | null;   // ex: '2026-10-25T23:59:00'
    heureMin?: string | null;  // ex: '08:00'
    heureMax?: string | null;  // ex: '12:00'
    noteMin?: number | null;   // ex: 4 (étoiles)
    prixMax?: number | null;   // ex: 15
    placesMin?: number | null; // ex: 2
  }