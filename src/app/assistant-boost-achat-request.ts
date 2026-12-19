export interface AssistantBoostAchatRequest {
    /** id de l'offre affichée à l'écran : le serveur répond 409 si elle a changé entre-temps */
    offreId: number | null;
    nombrePacks: number;
  }