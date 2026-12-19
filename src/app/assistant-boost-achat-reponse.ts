export interface AssistantBoostAchatReponse {
    achatId: number;
    statut: string;
    messagesCredites: number;
    prixPaye: number;
    pourcentageReduction: number;
    bonusRestant: number;
    /** Rempli plus tard quand le paiement Konnect sera branché */
    urlPaiement: string | null;
  }