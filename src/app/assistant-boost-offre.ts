export interface AssistantBoostOffre {
    id: number;
    pourcentageReduction: number;
    prixPackBase: number;
    prixPackReduit: number;
    prixParMessageBase: number;
    prixParMessageReduit: number;
    debut: string;
    fin: string;
    /** Secondes avant la fin de la réduction actuelle (compteur du haut de la page) */
    secondesRestantes: number;
  }