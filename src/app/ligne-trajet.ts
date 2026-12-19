export interface LigneTrajet {
    id: number;
    villeDepart: string;
    villeArrivee: string;
    prix: number | null;
    dateDepart: string | null;
    note?: number;     // 👈 AJOUTÉ : étoiles du conducteur
    places?: number;
  }
