import { Component, OnInit, OnChanges, Input, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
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
  imports: [CommonModule, TrajetMapComponent],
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
    private cdr: ChangeDetectorRef
  ) {}

  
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