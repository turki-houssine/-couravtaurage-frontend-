import { Injectable, NgZone } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { BehaviorSubject, Observable, firstValueFrom } from 'rxjs';
import { environment } from '../environments/environment';
import { PartageEnCours, SuiviTrajet } from './suivi';

const CLE_STOCKAGE = 'partagePositionEnCours';

/**
 * Suivi du conducteur en direct.
 *  - Côté conducteur : lit le GPS du téléphone et envoie la position toutes les ~3 s.
 *  - Côté passager : récupère l'état du suivi et crée le lien de partage pour un proche.
 * Le partage continue quand on change de page dans l'app (service global),
 * et reprend tout seul si la page est rechargée.
 */
@Injectable({ providedIn: 'root' })
export class SuiviService {
  private api = `${environment.apiUrl}/api/suivi`;

  private partageSujet = new BehaviorSubject<PartageEnCours | null>(null);
  readonly partage$ = this.partageSujet.asObservable();

  private erreurGpsSujet = new BehaviorSubject<string>('');
  readonly erreurGps$ = this.erreurGpsSujet.asObservable();

  private idSurveillance: number | null = null;
  private dernierEnvoi = 0;
  private envoiEnCours = false;
  private verrouEcran: any = null;
  private readonly INTERVALLE_ENVOI_MS = 3000;

  constructor(private http: HttpClient, private zone: NgZone) {
    // Reprise après un rechargement de la page
    try {
      const sauvegarde = sessionStorage.getItem(CLE_STOCKAGE);
      if (sauvegarde && localStorage.getItem('token')) {
        this.partageSujet.next(JSON.parse(sauvegarde));
        this.lancerGps();
      }
    } catch {
      /* rien */
    }
    // L'écran peut se rallumer : on redemande le verrou anti-veille
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.partageSujet.value) this.empecherVeille();
    });
  }

  get partageEnCours(): PartageEnCours | null {
    return this.partageSujet.value;
  }

  // Le JWT est ajouté à la main (l'intercepteur n'est pas activé dans app.config.ts)
  private entetes(): { headers: HttpHeaders } {
    const token = localStorage.getItem('token');
    return { headers: new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  // ───────────── API ─────────────

  etat(trajetId: number): Observable<SuiviTrajet> {
    return this.http.get<SuiviTrajet>(`${this.api}/${trajetId}`, this.entetes());
  }

  etatPublic(jeton: string): Observable<SuiviTrajet> {
    return this.http.get<SuiviTrajet>(`${this.api}/public/${jeton}`);
  }

  creerLienPartage(trajetId: number): Observable<{ jeton: string; url: string }> {
    return this.http.post<{ jeton: string; url: string }>(`${this.api}/${trajetId}/partage`, {}, this.entetes());
  }

  // ───────────── Conducteur ─────────────

  async demarrerPartage(trajet: { id: number; villeDepart: string; villeArrivee: string }): Promise<void> {
    if (!('geolocation' in navigator)) {
      throw new Error("Ce navigateur ne permet pas d'utiliser le GPS.");
    }
    await firstValueFrom(this.http.post(`${this.api}/${trajet.id}/demarrer`, {}, this.entetes()));

    const partage: PartageEnCours = {
      trajetId: trajet.id,
      villeDepart: trajet.villeDepart,
      villeArrivee: trajet.villeArrivee,
      arrive: false,
    };
    this.enregistrer(partage);
    this.lancerGps();
  }

  async signalerArrivee(): Promise<void> {
    const p = this.partageSujet.value;
    if (!p) return;
    await firstValueFrom(this.http.post(`${this.api}/${p.trajetId}/arrive`, {}, this.entetes()));
    this.enregistrer({ ...p, arrive: true });
  }

  async arreterPartage(): Promise<void> {
    const p = this.partageSujet.value;
    this.couperGps();
    this.enregistrer(null);
    if (p) {
      try {
        await firstValueFrom(this.http.post(`${this.api}/${p.trajetId}/terminer`, {}, this.entetes()));
      } catch {
        /* le serveur nettoie tout seul au bout de 3 h */
      }
    }
  }

  // ───────────── GPS ─────────────

  private lancerGps(): void {
    if (this.idSurveillance !== null || !('geolocation' in navigator)) return;
    this.erreurGpsSujet.next('');
    this.empecherVeille();

    this.idSurveillance = navigator.geolocation.watchPosition(
      (pos) => this.surPosition(pos),
      (err) => {
        const message =
          err.code === err.PERMISSION_DENIED
            ? 'Autorisez la localisation dans le navigateur pour partager votre position.'
            : 'Signal GPS faible… nouvel essai en cours.';
        this.zone.run(() => this.erreurGpsSujet.next(message));
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }
    );
  }

  private couperGps(): void {
    if (this.idSurveillance !== null) {
      navigator.geolocation.clearWatch(this.idSurveillance);
      this.idSurveillance = null;
    }
    try {
      this.verrouEcran?.release();
    } catch {
      /* rien */
    }
    this.verrouEcran = null;
  }

  private surPosition(pos: GeolocationPosition): void {
    const p = this.partageSujet.value;
    if (!p) return;
    if (this.erreurGpsSujet.value) this.zone.run(() => this.erreurGpsSujet.next(''));

    const maintenant = Date.now();
    if (this.envoiEnCours || maintenant - this.dernierEnvoi < this.INTERVALLE_ENVOI_MS) return;
    this.dernierEnvoi = maintenant;
    this.envoiEnCours = true;

    const c = pos.coords;
    const corps = {
      lat: c.latitude,
      lng: c.longitude,
      vitesse: c.speed != null && !isNaN(c.speed) ? Math.round(c.speed * 3.6) : null,
      cap: c.heading != null && !isNaN(c.heading) ? Math.round(c.heading) : null,
      precision: c.accuracy != null ? Math.round(c.accuracy) : null,
    };

    this.http.post(`${this.api}/${p.trajetId}/position`, corps, this.entetes()).subscribe({
      next: () => (this.envoiEnCours = false),
      error: (err) => {
        this.envoiEnCours = false;
        // Le serveur a oublié le suivi (redémarrage de Render...) : on le relance une fois,
        // et si ça ne marche pas (trajet terminé, annulé...) on arrête ici aussi
        if (err.status === 400) {
          this.http.post(`${this.api}/${p.trajetId}/demarrer`, {}, this.entetes()).subscribe({
            error: () => {
              this.couperGps();
              this.enregistrer(null);
              this.zone.run(() => this.erreurGpsSujet.next('Le suivi a été arrêté.'));
            },
          });
        }
      },
    });
  }

  /** Empêche l'écran du téléphone de se mettre en veille pendant le partage. */
  private async empecherVeille(): Promise<void> {
    try {
      const wl = (navigator as any).wakeLock;
      if (wl && !this.verrouEcran) {
        this.verrouEcran = await wl.request('screen');
        this.verrouEcran.addEventListener?.('release', () => (this.verrouEcran = null));
      }
    } catch {
      /* non supporté : pas grave */
    }
  }

  private enregistrer(p: PartageEnCours | null): void {
    try {
      if (p) sessionStorage.setItem(CLE_STOCKAGE, JSON.stringify(p));
      else sessionStorage.removeItem(CLE_STOCKAGE);
    } catch {
      /* rien */
    }
    this.zone.run(() => this.partageSujet.next(p));
  }
}
