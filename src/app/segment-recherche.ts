export interface SegmentRecherche {
    trajetId: number;
    latDepart: number;
    lngDepart: number;
    latArrivee: number;
    lngArrivee: number;
    lieuDepartTexte?: string;
    lieuArriveeTexte?: string;
  }