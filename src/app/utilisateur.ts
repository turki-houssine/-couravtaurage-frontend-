export interface Utilisateur {
  id?: number;
  nom: string;
  prenom: string;
  email: string;
  motDePasse: string;
  telephone?: string;
  dateInscription?: string;
  dateNaissance?: string;
  estVerifie?: boolean;
  photoUrl?: string;
  
  genre?: 'HOMME' | 'FEMME' | 'AUTRE';
  bio?: string;
  adresse?: string;
  ville?: string;
  accepteMusique?: boolean;
  accepteAnimaux?: boolean;
  accepteFumeur?: boolean;

  // 🔧 CORRIGÉ — le backend renvoie "noteMoyenneConducteur", pas "noteMoyenne"
  noteMoyenneConducteur?: number;

  // 🆕 AJOUTÉ — présents dans UtulisateurDto côté backend
  nombreAvisConducteur?: number;
  nombreTrajets?: number;
  nombrePassagers?: number;

  // ↩️ confiance et 🎁 parrainage
  nombreAnnulations?: number;
  nombreFilleuls?: number;
  codeParrain?: string; // envoyé seulement à l'inscription

  role?: 'ADMIN' | 'USER' | 'SUPER_ADMIN';
  noteMoyenne?: number;
}