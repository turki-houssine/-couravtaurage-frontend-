export interface ContactRequest {
    prenom: string;
    nom: string;
    email: string;
    telephone?: string;
    sujet: string;
    message: string;
  }