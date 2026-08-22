import { ReservationAffichee } from './reservation-affichee';

export interface ItemPanier extends ReservationAffichee {
  prixTotal: number;
  enPaiement?: boolean;
}