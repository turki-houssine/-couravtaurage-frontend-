export interface PositionConducteur {
  trajetId: number;
  lat: number;
  lng: number;
  vitesse?: number | null; // km/h
  cap?: number | null; // degrés
  precision?: number | null; // mètres
  date: string;
}

export interface SuiviTrajet {
  trajetId: number;
  actif: boolean;
  arriveAuRdv: boolean;
  demarreA?: string | null;
  position?: PositionConducteur | null;

  villeDepart: string;
  latDepart?: number | null;
  lngDepart?: number | null;
  villeArrivee: string;
  latArrivee?: number | null;
  lngArrivee?: number | null;
  dateDepart?: string | null;

  conducteurId?: number | null;
  conducteurPrenom?: string;
  conducteurNom?: string;
  conducteurPhotoUrl?: string | null;
  vehicule?: string | null;
  immatriculation?: string | null;
}

/** Événement temps réel « suivi » : DEMARRE, PROCHE, ARRIVE, TERMINE */
export interface EvenementSuivi {
  trajetId: number;
  statut: 'DEMARRE' | 'PROCHE' | 'ARRIVE' | 'TERMINE';
}

/** Trajet dont le conducteur (moi) partage actuellement sa position */
export interface PartageEnCours {
  trajetId: number;
  villeDepart: string;
  villeArrivee: string;
  arrive: boolean;
}
