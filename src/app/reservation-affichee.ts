export interface ReservationAffichee {
  id: number;
  nombrePlaces: number;
  statut: string;
  dateReservation: string;
  annulePourNonReponse: boolean;
  trajetId: number;
  villeDepart: string;
  villeArrivee: string;
  dateDepart?: string;
  conducteurId: number;
  conducteurNom: string;
  conducteurPrenom: string;
}