import { Membre } from "./membre";



export interface Groupe {
    id: number;
    nom: string;
    dateCreation: string;
    trajetId: number;
    adminId: number;
    adminNom: string;
    adminPrenom: string;
    membres: Membre[];
  }