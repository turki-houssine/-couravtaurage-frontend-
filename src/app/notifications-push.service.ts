import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom, take } from 'rxjs';
import { environment } from '../environments/environment';

/**
 * Notifications push : le téléphone reçoit une notification même quand l'app est fermée
 * (nouveau message, réservation, appel entrant, alerte de trajet…).
 * Fonctionne avec le service worker d'Angular (actif seulement en production).
 */
@Injectable({ providedIn: 'root' })
export class NotificationsPushService {
  private api = `${environment.apiUrl}/api/push`;

  constructor(private swPush: SwPush, private http: HttpClient) {}

  private entetes(): { headers: HttpHeaders } {
    const token = localStorage.getItem('token');
    return { headers: new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  /** Le navigateur sait recevoir des notifications push (et le service worker est actif). */
  get disponible(): boolean {
    return this.swPush.isEnabled && typeof window !== 'undefined' && 'Notification' in window;
  }

  get permission(): NotificationPermission | 'indisponible' {
    return this.disponible ? Notification.permission : 'indisponible';
  }

  /** Demande l'autorisation puis enregistre ce téléphone sur le serveur. */
  async activer(): Promise<void> {
    const { cle } = await firstValueFrom(this.http.get<{ cle: string }>(`${this.api}/cle-publique`));
    const abonnement = await this.swPush.requestSubscription({ serverPublicKey: cle });
    await firstValueFrom(this.http.post(`${this.api}/abonnement`, abonnement.toJSON(), this.entetes()));
  }

  /**
   * Au démarrage : si les notifications sont déjà autorisées, on renvoie l'abonnement
   * au serveur (utile après une reconnexion avec un autre compte).
   */
  async resynchroniser(): Promise<void> {
    if (!this.disponible || Notification.permission !== 'granted' || !localStorage.getItem('token')) return;
    try {
      const abonnement = await firstValueFrom(this.swPush.subscription.pipe(take(1)));
      if (abonnement) {
        await firstValueFrom(this.http.post(`${this.api}/abonnement`, abonnement.toJSON(), this.entetes()));
      } else {
        await this.activer();
      }
    } catch {
      /* pas grave : on réessaiera au prochain démarrage */
    }
  }

  envoyerTest(): Promise<any> {
    return firstValueFrom(this.http.post(`${this.api}/test`, {}, this.entetes()));
  }
}
