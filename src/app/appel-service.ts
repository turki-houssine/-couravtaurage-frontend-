import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { BehaviorSubject, Observable, Subject, map } from 'rxjs';
import type {
  IAgoraRTCClient,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
  ILocalTrack,
} from 'agora-rtc-sdk-ng';
import { environment } from '../environments/environment';
import { Appel, TypeAppel } from './appel';

/** Demande d'appel envoyée par la messagerie au composant global d'appel. */
export interface DemandeAppel {
  utilisateurId: number;
  nom: string;
  prenom: string;
  photoUrl?: string | null;
  type: TypeAppel;
}

export interface EvenementsAppel {
  onDistantRejoint: () => void;
  onDistantParti: () => void;
  onDistantVideo: (active: boolean) => void;
}

/**
 * Appels vocaux / vidéo.
 *  - La "sonnerie" (qui appelle qui, décroché, refusé...) passe par le backend Spring Boot.
 *  - Le son et l'image passent par Agora (le SDK est chargé seulement au premier appel).
 */
@Injectable({ providedIn: 'root' })
export class AppelService {
  private api = `${environment.apiUrl}/api/appels`;

  private client: IAgoraRTCClient | null = null;
  private micro: IMicrophoneAudioTrack | null = null;
  private camera: ICameraVideoTrack | null = null;

  // État partagé entre la messagerie (boutons 📞 🎥) et le composant global d'appel
  private occupeSujet = new BehaviorSubject<boolean>(false);
  readonly occupe$ = this.occupeSujet.asObservable();
  private demandesSujet = new Subject<DemandeAppel>();
  readonly demandes$ = this.demandesSujet.asObservable();

  constructor(private http: HttpClient) {}

  /** La messagerie demande un appel ; le composant global <app-appel-ui> s'en occupe. */
  demanderAppel(demande: DemandeAppel): void {
    if (!this.occupeSujet.value) this.demandesSujet.next(demande);
  }

  definirOccupe(occupe: boolean): void {
    if (this.occupeSujet.value !== occupe) this.occupeSujet.next(occupe);
  }

  // Le JWT est ajouté à la main (l'intercepteur n'est pas activé dans app.config.ts)
  private entetes(): { headers: HttpHeaders } {
    const token = localStorage.getItem('token');
    return { headers: new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  // ───────────── Backend (sonnerie) ─────────────

  demarrer(destinataireId: number, type: TypeAppel): Observable<Appel> {
    return this.http.post<Appel>(this.api, { destinataireId, type }, this.entetes());
  }

  /** null si personne ne m'appelle */
  appelEntrant(): Observable<Appel | null> {
    return this.http
      .get<Appel>(`${this.api}/entrant`, { ...this.entetes(), observe: 'response' })
      .pipe(map((r) => (r.status === 204 ? null : r.body)));
  }

  etat(id: number): Observable<Appel> {
    return this.http.get<Appel>(`${this.api}/${id}`, this.entetes());
  }

  accepter(id: number): Observable<Appel> {
    return this.http.post<Appel>(`${this.api}/${id}/accepter`, {}, this.entetes());
  }

  refuser(id: number): Observable<Appel> {
    return this.http.post<Appel>(`${this.api}/${id}/refuser`, {}, this.entetes());
  }

  terminer(id: number): Observable<Appel> {
    return this.http.post<Appel>(`${this.api}/${id}/terminer`, {}, this.entetes());
  }

  /** Raccroche même si l'onglet se ferme (fetch keepalive). */
  terminerEnQuittantLaPage(id: number): void {
    const token = localStorage.getItem('token');
    try {
      fetch(`${this.api}/${id}/terminer`, {
        method: 'POST',
        keepalive: true,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch {
      /* rien à faire */
    }
  }

  // ───────────── Agora (audio / vidéo) ─────────────

  async rejoindre(
    appel: Appel,
    elementLocal: HTMLElement | undefined,
    elementDistant: HTMLElement | undefined,
    evenements: EvenementsAppel
  ): Promise<void> {
    if (!appel.agoraAppId || !appel.canal || appel.agoraUid == null) {
      throw new Error('Informations Agora manquantes.');
    }

    // Import dynamique : le SDK (~1 Mo) n'est téléchargé que si on passe un appel
    const AgoraRTC = (await import('agora-rtc-sdk-ng')).default;
    AgoraRTC.setLogLevel(3); // seulement les avertissements

    const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
    this.client = client;

    client.on('user-joined', () => evenements.onDistantRejoint());
    client.on('user-left', () => evenements.onDistantParti());

    client.on('user-published', async (user, mediaType) => {
      await client.subscribe(user, mediaType);
      if (mediaType === 'audio') {
        user.audioTrack?.play();
      }
      if (mediaType === 'video' && elementDistant) {
        user.videoTrack?.play(elementDistant);
        evenements.onDistantVideo(true);
      }
    });

    client.on('user-unpublished', (_user, mediaType) => {
      if (mediaType === 'video') evenements.onDistantVideo(false);
    });

    await client.join(appel.agoraAppId, appel.canal, appel.agoraToken ?? null, appel.agoraUid);

    const pistes: ILocalTrack[] = [];
    this.micro = await AgoraRTC.createMicrophoneAudioTrack();
    pistes.push(this.micro);

    if (appel.type === 'VIDEO') {
      this.camera = await AgoraRTC.createCameraVideoTrack();
      if (elementLocal) this.camera.play(elementLocal);
      pistes.push(this.camera);
    }

    await client.publish(pistes);
  }

  async couperMicro(coupe: boolean): Promise<void> {
    await this.micro?.setMuted(coupe);
  }

  async couperCamera(coupee: boolean): Promise<void> {
    // setEnabled(false) éteint vraiment la caméra (le voyant s'éteint)
    await this.camera?.setEnabled(!coupee);
  }

  async quitter(): Promise<void> {
    try {
      this.micro?.close();
      this.camera?.close();
      if (this.client) {
        this.client.removeAllListeners();
        await this.client.leave();
      }
    } catch (e) {
      console.warn('Erreur en quittant le canal Agora :', e);
    } finally {
      this.micro = null;
      this.camera = null;
      this.client = null;
    }
  }
}
