export interface ReservationRequest {
    passagerId: number;
    trajetId: number;
    nombrePlaces: number;
    latDepart?: number;
    lngDepart?: number;
    latArrivee?: number;
    lngArrivee?: number;
    lieuDepartTexte?: string;
    lieuArriveeTexte?: string;
  }