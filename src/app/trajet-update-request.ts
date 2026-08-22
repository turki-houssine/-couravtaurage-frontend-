import { StatutTrajet } from "./statut-trajet";


export interface TrajetUpdateRequest {
    villeDepart?: string;
    villeArrivee?: string;
    dateDepart?: string;
    dateArrivee?: string;
    prixParPlace?: number;
    placesDisponibles: number;
    description?: string;
    statut?: StatutTrajet; 
  }
  

 