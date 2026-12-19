export type TypeAppel = 'AUDIO' | 'VIDEO';
export type StatutAppel = 'SONNE' | 'EN_COURS' | 'TERMINE' | 'REFUSE' | 'MANQUE';

export interface Appel {
  id: number;
  type: TypeAppel;
  statut: StatutAppel;

  appelantId: number;
  appelantNom: string;
  appelantPrenom: string;
  appelantPhotoUrl?: string | null;

  destinataireId: number;
  destinataireNom: string;
  destinatairePrenom: string;
  destinatairePhotoUrl?: string | null;

  dateCreation: string;
  dateReponse?: string | null;
  dateFin?: string | null;

  // Rempli seulement quand on doit rejoindre le canal Agora
  canal?: string;
  agoraAppId?: string;
  agoraToken?: string | null;
  agoraUid?: number;
}
