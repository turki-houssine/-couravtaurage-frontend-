export type MethodePaiement = 'CARTE_BANCAIRE' | 'ESPECES' | 'VIREMENT' | 'PORTEFEUILLE';
export type StatutPaiement = 'EN_ATTENTE' | 'REUSSI' | 'ECHOUE' | 'REMBOURSE';

export interface PaiementRequest {
  utilisateurId: number;
  trajetId?: number;
  montant: number;
  methode: MethodePaiement;
}

export interface Paiement {
  id: number;
  utilisateurId: number;
  trajetId?: number;
  montant: number;
  statut: StatutPaiement;
  methode: MethodePaiement;
  referenceTransaction: string;
  datePaiement: string;
}