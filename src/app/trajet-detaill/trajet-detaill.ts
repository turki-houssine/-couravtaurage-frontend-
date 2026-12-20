import { Component, OnInit, OnChanges, Input, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { HttpErrorResponse } from '@angular/common/http';
import { Service } from '../service/service';
import { Utilisateur } from '../utilisateur';
import { TrajetMapComponent } from '../trajet-map/trajet-map';
import { SegmentRecherche } from '../segment-recherche';
import { ReservationRequest } from '../reservation-request';
@Component({
  selector: 'app-trajet-detaill',
  standalone: true,
  templateUrl: './trajet-detaill.html',
  imports: [CommonModule, FormsModule, TrajetMapComponent],
  styleUrls: ['./trajet-detaill.css']
})
export class TrajetDetaill implements OnInit, OnChanges {

  @Input() trajetId!: number;
  segment: SegmentRecherche | null = null;
  trajet: any = null;
  conducteur: any = null;
  vehicule: any = null;
  loading = true;
  error = false;
  reservationEnCours = false;
  reservationSuccess = false;
  nombrePlaces = 1;
  reservationError: string | null = null;
  utilisateur: Utilisateur | null = null;
  showProfilModal = false;
  demandeEnvoyee = false;
  demandeError: string | null = null;

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef,
    private http: HttpClient
  ) {}

  // ── 🚩 Signalement ──
  signalementOuvert = false;
  motifSignalement = 'COMPORTEMENT';
  detailsSignalement = '';
  signalementEnCours = false;
  signalementEnvoye = false;
  messageSignalement = '';

  ouvrirSignalement(): void {
    if (!localStorage.getItem('token')) {
      this.messageSignalement = 'Connectez-vous pour signaler un problème.';
    } else {
      this.messageSignalement = '';
    }
    this.signalementEnvoye = false;
    this.detailsSignalement = '';
    this.signalementOuvert = true;
  }

  envoyerSignalement(): void {
    const token = localStorage.getItem('token');
    if (!token) return;
    this.signalementEnCours = true;
    this.http
      .post<any>(
        `${environment.apiUrl}/api/signalements`,
        {
          utilisateurId: this.trajet?.conducteurId,
          trajetId: this.trajetId,
          motif: this.motifSignalement,
          details: this.detailsSignalement,
        },
        { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) }
      )
      .subscribe({
        next: (r) => {
          this.signalementEnCours = false;
          this.signalementEnvoye = true;
          this.messageSignalement = r?.message ?? 'Merci, votre signalement a été envoyé.';
          this.cdr.detectChanges();
        },
        error: (e) => {
          this.signalementEnCours = false;
          this.messageSignalement = e?.error?.message ?? "Impossible d'envoyer le signalement.";
          this.cdr.detectChanges();
        },
      });
  }

  
  ngOnInit(): void {
    this.chargerSegment();
    this.chargerTrajet();
  }

  ngOnChanges(): void {
    if (this.trajetId) {
      this.chargerSegment();
      this.chargerTrajet();
    }
  }

  chargerTrajet(): void {
    if (!this.trajetId) return;

    this.loading = true;
    this.error = false;

    this.service.getTrajetById(this.trajetId).subscribe({
      next: (data: any) => {
        this.trajet = data;
        this.loading = false;
        this.cdr.detectChanges();
        this.chargerDatesSerie();

        console.log('🚗 TRAJET DATA:', data);

        if (data.conducteurId) {
          this.service.getUserById(data.conducteurId).subscribe({
            next: (user) => {
              this.conducteur = user;
              this.cdr.detectChanges();
            },
            error: () => { this.conducteur = null; }
          });
        }

        if (data.vehiculeId) {
          console.log('🚗 Fetching vehicule with id:', data.vehiculeId);
          this.service.getVehiculeById(data.vehiculeId).subscribe({
            next: (v) => {
              console.log('🚗 VEHICULE RECEIVED:', v);
              this.vehicule = v;
              this.cdr.detectChanges();
            },
            error: (err) => {
              console.error('🚗 ERREUR VEHICULE:', err);
              this.vehicule = null;
            }
          });
        } else {
          console.warn('🚗 Aucun vehiculeId trouvé sur le trajet !', data);
        }
      },
      error: (err: HttpErrorResponse) => {
        console.error("ERROR:", err);
        this.error = true;
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }
  private chargerSegment(): void {
    try {
      const seg = this.service.getSegmentSelectionne?.();
      this.segment = (seg && seg.trajetId === this.trajetId) ? seg : null;
    } catch (e) {
      console.error('Erreur chargement segment:', e);
      this.segment = null;
    }
  }
  calculerPrixTotal(): number {
    if (!this.trajet) return 0;

    if (this.segment && this.trajet.prixEstimeUnitaire != null) {
      return this.trajet.prixEstimeUnitaire * this.nombrePlaces;
    }
    if (this.trajet.prixParPlace == null) return 0;
    return this.trajet.prixParPlace * this.nombrePlaces;
  }


  reserver(): void {
    const email = localStorage.getItem('email');

    if (!email || !this.trajet) {
      this.reservationError = "Vous devez être connecté pour réserver.";
      return;
    }

    this.reservationEnCours = true;
    this.reservationError = null;

    this.service.user_dataill(email).subscribe({
      next: (userData: Utilisateur) => {
        this.utilisateur = userData;

        this.service.createReservation({
          passagerId: this.utilisateur.id!,
          trajetId: this.trajet.id,
          nombrePlaces: this.nombrePlaces,
          // 👇 AJOUT — undefined si pas de segment → le backend fallback sur le trajet complet
          latDepart: this.segment?.latDepart,
          lngDepart: this.segment?.lngDepart,
          latArrivee: this.segment?.latArrivee,
          lngArrivee: this.segment?.lngArrivee,
          lieuDepartTexte: this.segment?.lieuDepartTexte,
          lieuArriveeTexte: this.segment?.lieuArriveeTexte
        }).subscribe({
          next: () => {
            this.reservationEnCours = false;
            this.reservationSuccess = true;
            this.service.setSegmentSelectionne(null); // nettoyage
            this.cdr.detectChanges();
          },
          error: (err: HttpErrorResponse) => {
            this.reservationEnCours = false;
            this.reservationError = err.error?.message || 'Une erreur est survenue.';
            this.cdr.detectChanges();
          }
        });
      },
      error: () => {
        this.reservationEnCours = false;
        this.reservationError = 'Impossible de récupérer vos informations utilisateur.';
        this.cdr.detectChanges();
      }
    });
  }

  retour(): void {
    this.service.showSearch();
  }

  // ── 🔁 Trajet régulier : choisir ses dates ou s'abonner ──
  datesSerie: any[] = [];
  datesChoisies = new Set<number>();
  abonnement = false;
  resultatSerie: { datesReservees: string[]; datesRefusees: string[]; total: number } | null = null;

  get estSerie(): boolean {
    return this.datesSerie.length > 1;
  }

  private chargerDatesSerie(): void {
    this.datesSerie = [];
    this.datesChoisies = new Set<number>();
    this.abonnement = false;
    this.resultatSerie = null;
    if (!this.trajet?.serieId) return;
    this.service.getTrajetsSerie(this.trajet.serieId).subscribe({
      next: (liste) => {
        this.datesSerie = liste ?? [];
        // La date ouverte est cochée par défaut
        if (this.datesSerie.some((d) => d.id === this.trajet.id) && this.trajet.placesDisponibles > 0) {
          this.datesChoisies.add(this.trajet.id);
        }
        this.cdr.detectChanges();
      },
      error: () => {},
    });
  }

  basculerDate(d: any): void {
    if (d.placesDisponibles < this.nombrePlaces) return;
    this.abonnement = false;
    this.datesChoisies.has(d.id) ? this.datesChoisies.delete(d.id) : this.datesChoisies.add(d.id);
  }

  basculerAbonnement(): void {
    this.abonnement = !this.abonnement;
    this.datesChoisies = new Set(
      this.abonnement ? this.datesSerie.filter((d) => d.placesDisponibles >= this.nombrePlaces).map((d) => d.id) : []
    );
  }

  /** Jours de la semaine de la série, ex. « jeu., ven. » */
  get joursSerie(): string {
    const jours = new Map<number, string>();
    for (const d of this.datesSerie) {
      const date = new Date(d.dateDepart);
      jours.set((date.getDay() + 6) % 7, date.toLocaleDateString('fr-FR', { weekday: 'short' }));
    }
    return [...jours.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]).join(', ');
  }

  get totalSerie(): number {
    return this.datesSerie
      .filter((d) => this.datesChoisies.has(d.id))
      .reduce((s, d) => s + (Number(d.prixParPlace) || 0) * this.nombrePlaces, 0);
  }

  reserverDates(): void {
    const email = localStorage.getItem('email');
    if (!email || !this.trajet) {
      this.reservationError = 'Vous devez être connecté pour réserver.';
      return;
    }
    if (!this.datesChoisies.size) {
      this.reservationError = 'Choisissez au moins une date.';
      return;
    }
    this.reservationEnCours = true;
    this.reservationError = null;
    this.service.user_dataill(email).subscribe({
      next: (u: Utilisateur) => {
        this.service
          .reserverSerie({
            passagerId: u.id!,
            serieId: this.trajet.serieId,
            trajetIds: [...this.datesChoisies],
            toutesLesDates: this.abonnement,
            nombrePlaces: this.nombrePlaces,
          })
          .subscribe({
            next: (r) => {
              this.reservationEnCours = false;
              this.reservationSuccess = true;
              this.resultatSerie = r;
              this.cdr.detectChanges();
            },
            error: (err: HttpErrorResponse) => {
              this.reservationEnCours = false;
              this.reservationError = err.error?.message || 'Une erreur est survenue.';
              this.cdr.detectChanges();
            },
          });
      },
      error: () => {
        this.reservationEnCours = false;
        this.reservationError = 'Impossible de récupérer vos informations utilisateur.';
        this.cdr.detectChanges();
      },
    });
  }

  // ── 📤 Partage du trajet ──
  lienCopie = false;

  private lienTrajet(): string {
    return `${window.location.origin}/home?trajet=${this.trajetId}`;
  }

  private texteTrajet(): string {
    const t = this.trajet;
    if (!t) return 'Trajet en covoiturage sur Courvoiturage';
    const date = t.dateDepart
      ? new Date(t.dateDepart).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
      : '';
    return `🚗 Covoiturage ${t.villeDepart} → ${t.villeArrivee}${date ? ' le ' + date : ''} : ${t.placesDisponibles} place(s) à ${t.prixParPlace} DT.`;
  }

  lienWhatsapp(): string {
    return 'https://wa.me/?text=' + encodeURIComponent(this.texteTrajet() + ' ' + this.lienTrajet());
  }

  lienFacebook(): string {
    return 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(this.lienTrajet());
  }

  async partager(): Promise<void> {
    const nav: any = navigator;
    // Sur téléphone : la feuille de partage du système (WhatsApp, Messenger, SMS…)
    if (nav.share) {
      try {
        await nav.share({ title: 'Courvoiturage', text: this.texteTrajet(), url: this.lienTrajet() });
        return;
      } catch {
        /* partage annulé : on copie le lien à la place */
      }
    }
    try {
      await navigator.clipboard.writeText(this.texteTrajet() + ' ' + this.lienTrajet());
      this.lienCopie = true;
      this.cdr.detectChanges();
      setTimeout(() => {
        this.lienCopie = false;
        this.cdr.detectChanges();
      }, 2500);
    } catch {
      /* rien */
    }
  }

  // 🏅 Niveau du conducteur
  libelleNiveau(n: string): string {
    switch (n) {
      case 'AMBASSADEUR': return '👑 Ambassadeur';
      case 'CONFIRME': return '🥇 Conducteur confirmé';
      case 'REGULIER': return '🥈 Conducteur régulier';
      default: return '🌱 Nouveau conducteur';
    }
  }

  ouvrirProfilModal(): void {
    this.showProfilModal = true;
  }

  fermerProfilModal(): void {
    this.showProfilModal = false;
  }

  envoyerDemandeAmi(): void {
    const email = localStorage.getItem('email');
    if (!email) return;

    this.service.user_dataill(email).subscribe({
      next: (moi: Utilisateur) => {
        this.service.envoyerDemandeAmi({
          expediteurId: moi.id!,
          destinataireId: this.conducteur.id
        }).subscribe({
          next: () => {
            this.demandeEnvoyee = true;
            this.cdr.detectChanges();
          },
          error: (err: HttpErrorResponse) => {
            this.demandeError = err.error?.message || "Impossible d'envoyer la demande.";
            this.cdr.detectChanges();
          }
        });
      }
    });
  }

  getConducteurPhoto(): string {
    return this.service.getPhotoUrl(this.conducteur?.photoUrl);
  }

  getVehiculePhoto(): string {
    return this.service.getPhotoUrl(this.vehicule?.photoUrl);
  }
}