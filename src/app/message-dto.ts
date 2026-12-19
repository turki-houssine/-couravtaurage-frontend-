import { TypeMessage } from "./type-message";
export interface MessageDto {

  id: number;
  contenu: string;
  dateEnvoi: string;
  estLu: boolean;
  expediteurId: number;
  expediteurNom: string;
  expediteurPrenom: string;
  destinataireId: number;
  destinataireNom: string;
  destinatairePrenom: string;

  typeMessage: TypeMessage;
  audioUrl?: string;
  dureeAudio?: number;
  mediaUrl?: string | null; // photo ou vidéo Cloudinary (IMAGE / VIDEO)

  dateLecture?: string | null; // « Vu à 14:32 »
  reponseAId?: number | null; // réponse à un message précis
  reponseApercu?: string | null;
  reponseAuteurPrenom?: string | null;
  reactions?: { emoji: string; utilisateurId: number }[];
}