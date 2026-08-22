export interface FormulaireVehicule {
  
    vehiculeId?: number | null; // présent uniquement en mode MODIFICATION (absent = création)
    marque: string;
    modele: string;
    couleur: string;
    immatriculation: string;
    nombrePlaces: number | null;
  }