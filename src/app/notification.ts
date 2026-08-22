import { Utilisateur } from "./utilisateur";


export type TypeNotification = 'TRAJET_MODIFIE' | 'TRAJET_ANNULE' | 'RESERVATION_CONFIRMEE';
export interface Notification {
    id: number;
    destinataire: Utilisateur;
    trajet: any | null;
    type: TypeNotification;
    message: string;
    lu: boolean;
    dateCreation: string;
  }