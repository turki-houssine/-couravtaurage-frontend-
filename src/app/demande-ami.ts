import { Utilisateur } from "./utilisateur";



export interface DemandeAmi {
   
        id: number;
        expediteur: Utilisateur;
        destinataire: Utilisateur;
        statut: 'EN_ATTENTE' | 'ACCEPTEE' | 'REFUSEE';
        dateEnvoi: string;
      }
      

