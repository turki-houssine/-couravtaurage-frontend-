export interface ConversationDto {
    utilisateurId: number;
    nom: string;
    prenom: string;
    photoUrl?: string ;
    dernierMessage: string;
    dateDernierMessage: string;
    dernierMessageDeMoi: boolean;
    nombreNonLus: number;
  }