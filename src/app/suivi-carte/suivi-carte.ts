import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import * as L from 'leaflet';
import { Subscription } from 'rxjs';
import { environment } from '../../environments/environment';
import { SuiviService } from '../suivi-service';
import { TempsReelService } from '../temps-reel.service';
import { EvenementSuivi, PositionConducteur, SuiviTrajet } from '../suivi';
import { SosComponent } from '../sos/sos';

/**
 * Carte de suivi en direct du conducteur.
 *  - Dans l'app (trajetId) : positions reçues en temps réel par SSE.
 *  - Lien public pour un proche (jeton) : rafraîchie toutes les 4 secondes.
 * La voiture glisse en douceur d'une position à l'autre.
 */
@Component({
  selector: 'app-suivi-carte',
  standalone: true,
  imports: [CommonModule, SosComponent],
  templateUrl: './suivi-carte.html',
  styleUrl: './suivi-carte.css',
})
export class SuiviCarteComponent implements AfterViewInit, OnDestroy {
  @Input() trajetId: number | null = null;
  @Input() jeton: string | null = null;
  /** true = fenêtre par-dessus l'app (bouton fermer) ; false = page entière (lien public) */
  @Input() enFenetre = true;
  @Output() fermer = new EventEmitter<void>();

  @ViewChild('carteEl', { static: true }) carteEl!: ElementRef<HTMLDivElement>;

  suivi: SuiviTrajet | null = null;
  chargement = true;
  erreur = '';
  afficherSos = false;
  lienPartage: string | null = null;
  partageEnCours = false;
  messagePartage = '';
  maintenant = Date.now();

  private carte: L.Map | null = null;
  private marqueurVoiture: L.Marker | null = null;
  private marqueurDepart: L.Marker | null = null;
  private marqueurArrivee: L.Marker | null = null;
  private dejaCentre = false;
  private animation: number | null = null;
  private positionAffichee: [number, number] | null = null;
  private abonnements: Subscription[] = [];
  private minuterie: any = null;

  constructor(
    private suiviService: SuiviService,
    private tempsReel: TempsReelService,
    private cdr: ChangeDetectorRef
  ) {}

  ngAfterViewInit(): void {
    this.creerCarte();
    this.charger();

    if (this.trajetId) {
      // Dans l'app : temps réel
      this.abonnements.push(
        this.tempsReel.ecouter<PositionConducteur>('position').subscribe((p) => {
          if (p.trajetId === this.trajetId && this.suivi) {
            this.suivi.actif = true;
            this.suivi.position = p;
            this.afficherPosition(p);
          }
        }),
        this.tempsReel.ecouter<EvenementSuivi>('suivi').subscribe((e) => {
          if (e.trajetId === this.trajetId) this.charger();
        })
      );
    }

    // Lien public, ou temps réel coupé : on recharge toutes les 4 s.
    // Le compteur « il y a X s » est aussi mis à jour.
    this.minuterie = setInterval(() => {
      this.maintenant = Date.now();
      if (this.jeton || !this.tempsReel.connecte) this.charger(false);
      this.cdr.detectChanges();
    }, 4000);
  }

  ngOnDestroy(): void {
    this.abonnements.forEach((a) => a.unsubscribe());
    if (this.minuterie) clearInterval(this.minuterie);
    if (this.animation) cancelAnimationFrame(this.animation);
    this.carte?.remove();
  }

  // ───────────── Données ─────────────

  charger(afficherChargement = true): void {
    const requete = this.jeton
      ? this.suiviService.etatPublic(this.jeton)
      : this.trajetId
        ? this.suiviService.etat(this.trajetId)
        : null;
    if (!requete) return;
    if (afficherChargement && !this.suivi) this.chargement = true;

    requete.subscribe({
      next: (s) => {
        this.suivi = s;
        this.chargement = false;
        this.erreur = '';
        this.afficherPoints();
        if (s.position) this.afficherPosition(s.position);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.chargement = false;
        this.erreur = err.error?.message || 'Suivi indisponible.';
        this.cdr.detectChanges();
      },
    });
  }

  // ───────────── Textes affichés ─────────────

  get titre(): string {
    if (!this.suivi) return 'Suivi du trajet';
    return `${this.suivi.villeDepart} → ${this.suivi.villeArrivee}`;
  }

  get statut(): string {
    const s = this.suivi;
    if (!s) return '';
    if (!s.actif) return "Le conducteur n'a pas encore démarré le suivi.";
    if (!s.position) return 'En attente du signal GPS du conducteur…';
    if (s.arriveAuRdv) return '📍 Le conducteur est au point de rendez-vous';
    const eta = this.tempsEstime();
    return eta ? `🚗 Arrive dans ~${eta}` : '🚗 En route';
  }

  get detailDistance(): string {
    const s = this.suivi;
    if (!s?.position) return '';
    const cible = this.cible();
    if (!cible) return '';
    const km = this.distanceKm(s.position.lat, s.position.lng, cible[0], cible[1]);
    const texte = km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
    return `${texte} ${s.arriveAuRdv ? "de l'arrivée" : 'du point de départ'}`;
  }

  get fraicheur(): string {
    const p = this.suivi?.position;
    if (!p) return '';
    const secondes = Math.max(0, Math.round((this.maintenant - new Date(p.date).getTime()) / 1000));
    if (secondes < 15) return 'Position en direct';
    if (secondes < 60) return `Dernière position il y a ${secondes} s`;
    return `⚠️ Dernière position il y a ${Math.round(secondes / 60)} min`;
  }

  get positionAncienne(): boolean {
    const p = this.suivi?.position;
    return !!p && this.maintenant - new Date(p.date).getTime() > 60_000;
  }

  // ───────────── Partage / SOS ─────────────

  partagerAvecUnProche(): void {
    if (!this.trajetId || this.partageEnCours) return;
    this.partageEnCours = true;
    this.messagePartage = '';

    const envoyer = async (url: string) => {
      const texte = `Suis mon covoiturage ${this.titre} en direct :`;
      try {
        if ((navigator as any).share) {
          await (navigator as any).share({ title: 'Suivi de mon trajet', text: texte, url });
          this.messagePartage = 'Lien partagé ✓';
        } else {
          await navigator.clipboard.writeText(url);
          this.messagePartage = 'Lien copié ✓ — collez-le dans WhatsApp ou un SMS';
        }
      } catch {
        this.messagePartage = url;
      }
      this.partageEnCours = false;
      this.cdr.detectChanges();
    };

    if (this.lienPartage) {
      envoyer(this.lienPartage);
      return;
    }
    this.suiviService.creerLienPartage(this.trajetId).subscribe({
      next: (r) => {
        this.lienPartage = r.url;
        envoyer(r.url);
      },
      error: (err) => {
        this.partageEnCours = false;
        this.messagePartage = err.error?.message || 'Impossible de créer le lien.';
        this.cdr.detectChanges();
      },
    });
  }

  ouvrirSos(): void {
    // On prépare le lien de suivi pour le joindre au message d'urgence
    if (this.trajetId && !this.lienPartage) {
      this.suiviService.creerLienPartage(this.trajetId).subscribe({
        next: (r) => (this.lienPartage = r.url),
        error: () => {},
      });
    }
    this.afficherSos = true;
  }

  recentrer(): void {
    const p = this.suivi?.position;
    if (p && this.carte) this.carte.setView([p.lat, p.lng], Math.max(this.carte.getZoom(), 14));
  }

  // ───────────── Carte ─────────────

  private creerCarte(): void {
    this.carte = L.map(this.carteEl.nativeElement, { zoomControl: true }).setView([36.8065, 10.1815], 8);
    L.tileLayer(
      `https://api.mapbox.com/styles/v1/mapbox/navigation-night-v1/tiles/{z}/{x}/{y}?access_token=${environment.mapboxToken}`,
      {
        attribution: '&copy; <a href="https://www.mapbox.com/">Mapbox</a> &copy; OpenStreetMap contributors',
        maxZoom: 19,
        tileSize: 512,
        zoomOffset: -1,
      }
    ).addTo(this.carte);
    // La fenêtre s'ouvre avec une animation : on recalcule la taille ensuite
    setTimeout(() => this.carte?.invalidateSize(), 300);
  }

  private afficherPoints(): void {
    const s = this.suivi;
    if (!s || !this.carte) return;

    if (s.latDepart != null && s.lngDepart != null && !this.marqueurDepart) {
      this.marqueurDepart = L.marker([s.latDepart, s.lngDepart], { icon: this.icone('🟢', 'depart') })
        .addTo(this.carte)
        .bindTooltip(`Départ : ${s.villeDepart}`);
    }
    if (s.latArrivee != null && s.lngArrivee != null && !this.marqueurArrivee) {
      this.marqueurArrivee = L.marker([s.latArrivee, s.lngArrivee], { icon: this.icone('🏁', 'arrivee') })
        .addTo(this.carte)
        .bindTooltip(`Arrivée : ${s.villeArrivee}`);
    }
    if (!s.position && !this.dejaCentre && s.latDepart != null && s.lngDepart != null) {
      this.carte.setView([s.latDepart, s.lngDepart], 12);
    }
  }

  private afficherPosition(p: PositionConducteur): void {
    if (!this.carte) return;
    const cible: [number, number] = [p.lat, p.lng];

    if (!this.marqueurVoiture) {
      this.marqueurVoiture = L.marker(cible, { icon: this.iconeVoiture(p.cap), zIndexOffset: 1000 }).addTo(this.carte);
      this.positionAffichee = cible;
    } else {
      this.marqueurVoiture.setIcon(this.iconeVoiture(p.cap));
      this.glisserVers(cible);
    }

    if (!this.dejaCentre) {
      this.dejaCentre = true;
      this.carte.setView(cible, 14);
    }
  }

  /** Déplace la voiture en douceur (1,5 s) au lieu de la faire sauter. */
  private glisserVers(cible: [number, number]): void {
    if (!this.marqueurVoiture) return;
    const depart = this.positionAffichee ?? cible;
    const debut = performance.now();
    const duree = 1500;
    if (this.animation) cancelAnimationFrame(this.animation);

    const etape = (t: number) => {
      const k = Math.min(1, (t - debut) / duree);
      const lat = depart[0] + (cible[0] - depart[0]) * k;
      const lng = depart[1] + (cible[1] - depart[1]) * k;
      this.marqueurVoiture?.setLatLng([lat, lng]);
      this.positionAffichee = [lat, lng];
      this.animation = k < 1 ? requestAnimationFrame(etape) : null;
    };
    this.animation = requestAnimationFrame(etape);
  }

  private icone(emoji: string, classe: string): L.DivIcon {
    return L.divIcon({
      className: 'suivi-icone suivi-icone--' + classe,
      html: `<span>${emoji}</span>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
  }

  private iconeVoiture(cap?: number | null): L.DivIcon {
    const rotation = cap != null ? `transform: rotate(${cap}deg);` : '';
    return L.divIcon({
      className: 'suivi-icone suivi-icone--voiture',
      html: `<div class="suivi-voiture"><span class="suivi-voiture__fleche" style="${rotation}">▲</span>🚗</div>`,
      iconSize: [46, 46],
      iconAnchor: [23, 23],
    });
  }

  // ───────────── Calculs ─────────────

  private cible(): [number, number] | null {
    const s = this.suivi;
    if (!s) return null;
    if (s.arriveAuRdv) {
      return s.latArrivee != null && s.lngArrivee != null ? [s.latArrivee, s.lngArrivee] : null;
    }
    return s.latDepart != null && s.lngDepart != null ? [s.latDepart, s.lngDepart] : null;
  }

  /** Temps estimé : distance × 1,3 (les routes ne sont pas en ligne droite) / vitesse. */
  private tempsEstime(): string | null {
    const s = this.suivi;
    const cible = this.cible();
    if (!s?.position || !cible) return null;
    const km = this.distanceKm(s.position.lat, s.position.lng, cible[0], cible[1]) * 1.3;
    if (km < 0.15) return '1 min';
    const vitesse = s.position.vitesse && s.position.vitesse > 15 ? s.position.vitesse : 40;
    const minutes = Math.max(1, Math.round((km / vitesse) * 60));
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
  }

  private distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const r = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
}
