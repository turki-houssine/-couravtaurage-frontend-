import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, firstValueFrom } from 'rxjs';
import { environment } from '../environments/environment';
import { MessageDto } from './message-dto';
import { MessageGroupe } from './message-groupe';

interface SignatureCloudinary {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
  uploadUrl: string;
}

export interface MediaEnvoye {
  url: string;
  type: 'IMAGE' | 'VIDEO';
  duree?: number;
}

export interface MediaMessageRequest {
  destinataireId?: number;
  groupeId?: number;
  typeMessage: 'IMAGE' | 'VIDEO';
  mediaUrl: string;
  dureeMedia?: number;
  legende?: string;
}

/**
 * Photos et vidéos de la messagerie :
 *  1. le backend donne une signature Cloudinary (la clé secrète reste sur le serveur) ;
 *  2. le navigateur envoie le fichier directement à Cloudinary (avec la progression) ;
 *  3. on enregistre ensuite le message avec l'URL obtenue.
 */
@Injectable({ providedIn: 'root' })
export class MediaService {
  private apiUrl = environment.apiUrl;

  readonly TAILLE_MAX_IMAGE = 10 * 1024 * 1024; // 10 Mo
  readonly TAILLE_MAX_VIDEO = 50 * 1024 * 1024; // 50 Mo

  constructor(private http: HttpClient) {}

  // Le JWT est ajouté à la main (l'intercepteur n'est pas activé dans app.config.ts)
  private entetes(): { headers: HttpHeaders } {
    const token = localStorage.getItem('token');
    return { headers: new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  typeDuFichier(fichier: File): 'IMAGE' | 'VIDEO' | null {
    if (fichier.type.startsWith('image/')) return 'IMAGE';
    if (fichier.type.startsWith('video/')) return 'VIDEO';
    return null;
  }

  async envoyerVersCloudinary(fichier: File, onProgression: (pct: number) => void): Promise<MediaEnvoye> {
    const sig = await firstValueFrom(
      this.http.get<SignatureCloudinary>(`${this.apiUrl}/api/media/signature`, this.entetes())
    );

    const form = new FormData();
    form.append('file', fichier);
    form.append('api_key', sig.apiKey);
    form.append('timestamp', String(sig.timestamp));
    form.append('folder', sig.folder);
    form.append('signature', sig.signature);

    // XMLHttpRequest (et pas HttpClient) : pas d'en-tête JWT envoyé à Cloudinary + suivi de progression
    const reponse: any = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', sig.uploadUrl);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgression(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) resolve(json);
          else reject(new Error(json?.error?.message || `Erreur Cloudinary (${xhr.status})`));
        } catch {
          reject(new Error(`Erreur Cloudinary (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error('Connexion à Cloudinary impossible.'));
      xhr.send(form);
    });

    return {
      url: reponse.secure_url,
      type: reponse.resource_type === 'video' ? 'VIDEO' : 'IMAGE',
      duree: reponse.duration ? Math.round(reponse.duration) : undefined,
    };
  }

  envoyerMessageMedia(dto: MediaMessageRequest): Observable<MessageDto> {
    return this.http.post<MessageDto>(`${this.apiUrl}/api/messages/media`, dto, this.entetes());
  }

  envoyerMessageMediaGroupe(dto: MediaMessageRequest): Observable<MessageGroupe> {
    return this.http.post<MessageGroupe>(`${this.apiUrl}/api/messages/groupe/media`, dto, this.entetes());
  }

  /** Version allégée de l'image pour l'affichage dans la bulle (Cloudinary redimensionne à la volée). */
  miniature(url?: string | null): string {
    if (!url) return '';
    return url.includes('/image/upload/')
      ? url.replace('/image/upload/', '/image/upload/w_520,c_limit,q_auto,f_auto/')
      : url;
  }
}
