import { Injectable, NgZone } from '@angular/core';
import { BehaviorSubject, Observable, Subject, filter, map } from 'rxjs';
import { environment } from '../environments/environment';

export interface EvenementTempsReel {
  type: string;
  donnees: any;
}

/**
 * Connexion temps réel (SSE) avec le backend.
 * Le serveur envoie les nouveautés (messages, appels...) dès qu'elles arrivent :
 * plus besoin de redemander toutes les 3 à 15 secondes.
 * On utilise fetch (et pas EventSource) pour pouvoir envoyer le JWT dans l'en-tête.
 */
@Injectable({ providedIn: 'root' })
export class TempsReelService {
  private sujet = new Subject<EvenementTempsReel>();
  readonly evenements$ = this.sujet.asObservable();

  private connecteSujet = new BehaviorSubject<boolean>(false);
  readonly connecte$ = this.connecteSujet.asObservable();

  private demarre = false;
  private controleur: AbortController | null = null;
  private timerReconnexion: any = null;
  private delai = 2000;

  constructor(private zone: NgZone) {}

  get connecte(): boolean {
    return this.connecteSujet.value;
  }

  /** À appeler une fois (App) : se connecte dès qu'un token est présent, et se reconnecte tout seul. */
  demarrer(): void {
    if (this.demarre) return;
    this.demarre = true;
    this.connecter();
  }

  arreter(): void {
    this.demarre = false;
    if (this.timerReconnexion) clearTimeout(this.timerReconnexion);
    this.controleur?.abort();
    this.changerEtat(false);
  }

  /** Les données d'un type d'événement (ex. 'message', 'appel'). */
  ecouter<T = any>(type: string): Observable<T> {
    return this.evenements$.pipe(
      filter((e) => e.type === type),
      map((e) => e.donnees as T)
    );
  }

  private async connecter(): Promise<void> {
    const token = localStorage.getItem('token');
    if (!token) {
      // Pas connecté : on revérifie plus tard (après la connexion de l'utilisateur)
      this.planifier(5000);
      return;
    }

    this.controleur = new AbortController();
    let recu = false;

    try {
      const reponse = await fetch(`${environment.apiUrl}/api/temps-reel`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
        signal: this.controleur.signal,
        cache: 'no-store',
      });
      if (!reponse.ok || !reponse.body) throw new Error('HTTP ' + reponse.status);

      const lecteur = reponse.body.getReader();
      const decodeur = new TextDecoder();
      let tampon = '';

      while (true) {
        const { value, done } = await lecteur.read();
        if (done) break;
        recu = true;
        tampon += decodeur.decode(value, { stream: true }).replace(/\r/g, '');

        let fin: number;
        while ((fin = tampon.indexOf('\n\n')) >= 0) {
          const bloc = tampon.slice(0, fin);
          tampon = tampon.slice(fin + 2);
          this.traiterBloc(bloc);
        }
      }
    } catch (e: any) {
      if (e?.name === 'AbortError' && !this.demarre) return; // arrêt volontaire
    }

    this.changerEtat(false);
    if (!this.demarre) return;

    // Reconnexion : rapide si la connexion avait marché, puis de plus en plus espacée en cas d'erreur
    if (recu) this.delai = 2000;
    this.planifier(this.delai);
    this.delai = Math.min(this.delai * 2, 30000);
  }

  private traiterBloc(bloc: string): void {
    let type = 'message';
    const lignesData: string[] = [];

    for (const ligne of bloc.split('\n')) {
      if (!ligne || ligne.startsWith(':')) continue; // commentaire (ping)
      const pos = ligne.indexOf(':');
      const champ = pos >= 0 ? ligne.slice(0, pos) : ligne;
      let valeur = pos >= 0 ? ligne.slice(pos + 1) : '';
      if (valeur.startsWith(' ')) valeur = valeur.slice(1);
      if (champ === 'event') type = valeur;
      else if (champ === 'data') lignesData.push(valeur);
    }
    if (lignesData.length === 0) return;

    let donnees: any = lignesData.join('\n');
    try {
      donnees = JSON.parse(donnees);
    } catch {
      /* texte simple */
    }

    if (type === 'connecte') {
      this.changerEtat(true);
      return;
    }
    this.zone.run(() => this.sujet.next({ type, donnees }));
  }

  private changerEtat(connecte: boolean): void {
    if (this.connecteSujet.value !== connecte) {
      this.zone.run(() => this.connecteSujet.next(connecte));
    }
  }

  private planifier(ms: number): void {
    if (this.timerReconnexion) clearTimeout(this.timerReconnexion);
    this.timerReconnexion = setTimeout(() => this.connecter(), ms);
  }
}
