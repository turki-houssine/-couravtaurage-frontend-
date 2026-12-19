import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { AppelService, DemandeAppel } from '../appel-service';
import { Appel, TypeAppel } from '../appel';
import { TempsReelService } from '../temps-reel.service';
import { Service } from '../service/service';

/**
 * Fenêtres d'appel (appel entrant + appel en cours), affichées sur TOUTES les pages.
 * Les appels entrants arrivent en temps réel (SSE) ; si le temps réel est coupé,
 * on vérifie toutes les 4 secondes à la place.
 */
@Component({
  selector: 'app-appel-ui',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './appel-ui.html',
  styleUrl: './appel-ui.css',
})
export class AppelUiComponent implements OnInit, OnDestroy {
  appelActif: Appel | null = null; // appel sortant ou décroché
  appelEntrant: Appel | null = null; // quelqu'un m'appelle
  etatAppel: 'sortant' | 'connexion' | 'en-cours' | null = null;
  interlocuteur: { nom: string; prenom: string; photoUrl?: string | null } | null = null;
  dureeAppel = 0;
  microCoupe = false;
  cameraCoupee = false;
  distantAVideo = false;
  messageAppel = '';

  @ViewChild('videoLocale') videoLocale?: ElementRef<HTMLDivElement>;
  @ViewChild('videoDistante') videoDistante?: ElementRef<HTMLDivElement>;

  private abonnements: Subscription[] = [];
  private pollingSecours: any = null;
  private timerAppel: any = null;
  private timerMessageAppel: any = null;
  private sonnerie: { ctx: AudioContext; timer: any } | null = null;

  constructor(
    private appelService: AppelService,
    private tempsReel: TempsReelService,
    private service: Service,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    // Appel demandé depuis la messagerie (boutons 📞 / 🎥)
    this.abonnements.push(this.appelService.demandes$.subscribe((d) => this.lancerAppel(d)));

    // Événements temps réel : nouvel appel entrant ou changement d'état
    this.abonnements.push(this.tempsReel.ecouter<Appel>('appel').subscribe((a) => this.surEvenementAppel(a)));

    // Au (re)branchement du temps réel, on vérifie qu'on n'a rien raté
    this.abonnements.push(
      this.tempsReel.connecte$.subscribe((ok) => {
        if (ok) this.verifierAppelEntrant();
      })
    );

    // Secours si le temps réel est coupé : vérification toutes les 4 s
    this.pollingSecours = setInterval(() => {
      if (!localStorage.getItem('token')) return;
      if (this.appelActif) {
        if (!this.tempsReel.connecte) this.verifierAppelActif();
      } else if (!this.tempsReel.connecte) {
        this.verifierAppelEntrant();
      }
    }, 4000);
  }

  ngOnDestroy(): void {
    this.abonnements.forEach((a) => a.unsubscribe());
    if (this.pollingSecours) clearInterval(this.pollingSecours);
    if (this.timerMessageAppel) clearTimeout(this.timerMessageAppel);
    if (this.appelActif) this.appelService.terminer(this.appelActif.id).subscribe({ error: () => {} });
    this.finirAppel('');
  }

  // Si l'onglet est fermé pendant un appel, on raccroche quand même
  @HostListener('window:beforeunload')
  onFermeturePage(): void {
    if (this.appelActif) this.appelService.terminerEnQuittantLaPage(this.appelActif.id);
    if (this.appelEntrant) this.appelService.terminerEnQuittantLaPage(this.appelEntrant.id);
  }

  // ───────────── Actions ─────────────

  lancerAppel(d: DemandeAppel): void {
    if (this.appelActif || this.appelEntrant) return;
    this.appelService.definirOccupe(true);

    this.appelService.demarrer(d.utilisateurId, d.type).subscribe({
      next: async (appel) => {
        this.appelActif = appel;
        this.etatAppel = 'sortant';
        this.interlocuteur = { nom: d.nom, prenom: d.prenom, photoUrl: d.photoUrl };
        this.reinitialiserControles();
        this.cdr.detectChanges(); // crée les zones vidéo avant de rejoindre le canal

        try {
          await this.appelService.rejoindre(
            appel,
            this.videoLocale?.nativeElement,
            this.videoDistante?.nativeElement,
            this.evenementsAgora()
          );
        } catch (e) {
          console.error('Erreur Agora :', e);
          this.appelService.terminer(appel.id).subscribe({ error: () => {} });
          this.finirAppel(this.messageErreurMedia(e, d.type));
          return;
        }

        if (this.etatAppel === 'sortant') this.demarrerSonnerie('sortante');
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.appelService.definirOccupe(false);
        this.afficherMessageAppel(err.error?.message || "Impossible de lancer l'appel.");
      },
    });
  }

  accepterAppel(): void {
    const appel = this.appelEntrant;
    if (!appel) return;
    this.arreterSonnerie();

    this.appelService.accepter(appel.id).subscribe({
      next: async (a) => {
        this.appelEntrant = null;
        this.appelActif = a;
        this.etatAppel = 'connexion';
        this.interlocuteur = { nom: a.appelantNom, prenom: a.appelantPrenom, photoUrl: a.appelantPhotoUrl };
        this.reinitialiserControles();
        this.cdr.detectChanges();

        try {
          await this.appelService.rejoindre(
            a,
            this.videoLocale?.nativeElement,
            this.videoDistante?.nativeElement,
            this.evenementsAgora()
          );
        } catch (e) {
          console.error('Erreur Agora :', e);
          this.appelService.terminer(a.id).subscribe({ error: () => {} });
          this.finirAppel(this.messageErreurMedia(e, a.type));
          return;
        }
        this.passerEnCours();
      },
      error: (err) => {
        this.appelEntrant = null;
        this.appelService.definirOccupe(false);
        this.afficherMessageAppel(err.error?.message || "L'appel n'est plus disponible.");
      },
    });
  }

  refuserAppel(): void {
    const appel = this.appelEntrant;
    if (!appel) return;
    this.arreterSonnerie();
    this.appelEntrant = null;
    this.appelService.definirOccupe(false);
    this.appelService.refuser(appel.id).subscribe({ error: () => {} });
    this.cdr.detectChanges();
  }

  raccrocher(): void {
    const appel = this.appelActif;
    if (!appel) return;
    this.appelService.terminer(appel.id).subscribe({ error: () => {} });
    this.finirAppel('Appel terminé');
  }

  async basculerMicro(): Promise<void> {
    this.microCoupe = !this.microCoupe;
    await this.appelService.couperMicro(this.microCoupe);
    this.cdr.detectChanges();
  }

  async basculerCamera(): Promise<void> {
    this.cameraCoupee = !this.cameraCoupee;
    await this.appelService.couperCamera(this.cameraCoupee);
    this.cdr.detectChanges();
  }

  texteEtatAppel(): string {
    switch (this.etatAppel) {
      case 'sortant':
        return 'Appel en cours…';
      case 'connexion':
        return 'Connexion…';
      case 'en-cours':
        return this.formatDuree(this.dureeAppel);
      default:
        return '';
    }
  }

  photoUrl(url?: string | null): string {
    return this.service.getPhotoUrl(url);
  }

  initiales(nom?: string, prenom?: string): string {
    return `${prenom?.charAt(0) ?? ''}${nom?.charAt(0) ?? ''}`.toUpperCase();
  }

  // ───────────── Événements ─────────────

  private surEvenementAppel(a: Appel): void {
    // Changement d'état de l'appel en cours
    if (this.appelActif && a.id === this.appelActif.id) {
      this.appliquerEtat(a);
      return;
    }

    // Nouvel appel qui sonne pour moi
    if (a.statut === 'SONNE' && !this.appelActif && !this.appelEntrant) {
      this.appelEntrant = a;
      this.appelService.definirOccupe(true);
      this.demarrerSonnerie('entrante');
      this.cdr.detectChanges();
      return;
    }

    // L'appelant a raccroché avant que je décroche
    if (this.appelEntrant && a.id === this.appelEntrant.id && a.statut !== 'SONNE') {
      this.appelEntrant = null;
      this.arreterSonnerie();
      this.appelService.definirOccupe(false);
      this.cdr.detectChanges();
    }
  }

  private appliquerEtat(a: Appel): void {
    if (a.statut === 'EN_COURS' && this.etatAppel === 'sortant') {
      this.passerEnCours();
    } else if (a.statut === 'REFUSE') {
      this.finirAppel('Appel refusé');
    } else if (a.statut === 'MANQUE') {
      this.finirAppel('Pas de réponse');
    } else if (a.statut === 'TERMINE') {
      this.finirAppel('Appel terminé');
    }
  }

  private verifierAppelEntrant(): void {
    if (!localStorage.getItem('token') || this.appelActif) return;
    this.appelService.appelEntrant().subscribe({
      next: (appel) => {
        if (appel) this.surEvenementAppel(appel);
        else if (this.appelEntrant) {
          this.appelEntrant = null;
          this.arreterSonnerie();
          this.appelService.definirOccupe(false);
          this.cdr.detectChanges();
        }
      },
      error: () => {},
    });
  }

  private verifierAppelActif(): void {
    const appel = this.appelActif;
    if (!appel) return;
    this.appelService.etat(appel.id).subscribe({
      next: (a) => {
        if (this.appelActif?.id === a.id) this.appliquerEtat(a);
      },
      error: () => {},
    });
  }

  private evenementsAgora() {
    return {
      onDistantRejoint: () => {
        if (this.etatAppel !== 'en-cours') this.passerEnCours();
      },
      onDistantParti: () => {
        // L'autre a raccroché (ou perdu la connexion)
        if (this.appelActif) this.raccrocher();
      },
      onDistantVideo: (active: boolean) => {
        this.distantAVideo = active;
        this.cdr.detectChanges();
      },
    };
  }

  private passerEnCours(): void {
    if (this.etatAppel === 'en-cours') return;
    this.etatAppel = 'en-cours';
    this.arreterSonnerie();
    this.dureeAppel = 0;
    if (this.timerAppel) clearInterval(this.timerAppel);
    this.timerAppel = setInterval(() => {
      this.dureeAppel++;
      this.cdr.detectChanges();
    }, 1000);
    this.cdr.detectChanges();
  }

  private finirAppel(message: string): void {
    if (this.timerAppel) clearInterval(this.timerAppel);
    this.timerAppel = null;
    this.arreterSonnerie();
    this.appelService.quitter();

    this.appelActif = null;
    this.appelEntrant = null;
    this.etatAppel = null;
    this.interlocuteur = null;
    this.distantAVideo = false;
    this.dureeAppel = 0;
    this.appelService.definirOccupe(false);

    if (message) this.afficherMessageAppel(message);
    this.cdr.detectChanges();
  }

  private reinitialiserControles(): void {
    this.microCoupe = false;
    this.cameraCoupee = false;
    this.distantAVideo = false;
    this.dureeAppel = 0;
  }

  private afficherMessageAppel(message: string): void {
    this.messageAppel = message;
    if (this.timerMessageAppel) clearTimeout(this.timerMessageAppel);
    this.timerMessageAppel = setTimeout(() => {
      this.messageAppel = '';
      this.cdr.detectChanges();
    }, 3500);
    this.cdr.detectChanges();
  }

  private messageErreurMedia(e: any, type: TypeAppel): string {
    const nom = String(e?.name || e?.code || '');
    if (nom.includes('PERMISSION') || nom.includes('NotAllowed')) {
      return type === 'VIDEO'
        ? 'Autorisez le micro et la caméra dans le navigateur.'
        : 'Autorisez le micro dans le navigateur.';
    }
    if (nom.includes('NOT_FOUND') || nom.includes('NotFound')) {
      return type === 'VIDEO' ? 'Aucune caméra ou micro détecté.' : 'Aucun micro détecté.';
    }
    return "La connexion de l'appel a échoué.";
  }

  private formatDuree(secondes: number): string {
    const m = Math.floor(secondes / 60);
    const s = secondes % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  // Petite sonnerie générée par le navigateur (pas de fichier audio à héberger)
  private demarrerSonnerie(sens: 'entrante' | 'sortante'): void {
    this.arreterSonnerie();
    try {
      const ctx = new AudioContext();
      const bip = () => {
        const notes = sens === 'entrante' ? [880, 660] : [440];
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = freq;
          gain.gain.value = 0.06;
          osc.connect(gain).connect(ctx.destination);
          const debut = ctx.currentTime + i * 0.25;
          osc.start(debut);
          osc.stop(debut + (sens === 'entrante' ? 0.22 : 0.9));
        });
      };
      bip();
      this.sonnerie = { ctx, timer: setInterval(bip, sens === 'entrante' ? 1500 : 3000) };
    } catch {
      this.sonnerie = null; // pas de son possible : l'appel fonctionne quand même
    }
  }

  private arreterSonnerie(): void {
    if (!this.sonnerie) return;
    clearInterval(this.sonnerie.timer);
    this.sonnerie.ctx.close().catch(() => {});
    this.sonnerie = null;
  }
}
