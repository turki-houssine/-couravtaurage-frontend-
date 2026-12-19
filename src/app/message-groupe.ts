import { TypeMessage } from "./type-message";



export interface MessageGroupe {
  id: number;
  contenu: string;
  dateEnvoi: string;
  auteurId: number;
  auteurNom: string;
  auteurPrenom: string;
  auteurPhotoUrl: string;

  typeMessage: TypeMessage;
  audioUrl?: string;
  dureeAudio?: number;
  mediaUrl?: string | null; // photo ou vidéo Cloudinary (IMAGE / VIDEO)
}