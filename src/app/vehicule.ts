export interface Vehicule {
  id: number;
  marque: string;
  modele: string;
  couleur: string;
  immatriculation: string;
  nombrePlaces: number;
  proprietaireId: number;
  proprietaireNom: string;
  photoUrl?: string;
  annee?: number;
}