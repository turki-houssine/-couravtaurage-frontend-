import { Component, Input, Output, EventEmitter, OnInit, ChangeDetectorRef } from '@angular/core';
import { EmbarquementComponent } from '../embarquement/embarquement';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { TrajetUpdateRequest } from '../trajet-update-request';
import { TrajetCreateRequest } from '../trajet-create-request';
import { Service, Vehicule } from '../service/service';

import { Router } from '@angular/router';
import { SuiviService } from '../suivi-service';

@Component({
  selector: 'app-mytrajet',
  standalone: true,
  imports: [CommonModule, DatePipe, FormsModule, EmbarquementComponent],
  templateUrl: './mytrajet.html',
  styleUrl: './mytrajet.css',
})
export class Mytrajet implements OnInit {
  @Input() mesTrajets: any[] = [];
  @Output() trajetsChanged = new EventEmitter<void>();
  @Output() ajouterTrajetDemande = new EventEmitter<void>();

  rechercheDepart: string = '';
  rechercheArrivee: string = '';

  // 👇 Onglet actif : 'disponibles' ou 'historique'
  activeTab: 'disponibles' | 'historique' = 'disponibles';
  showPassagersModal = false;
  passagers: any[] = [];
  passagersChargement = false;
  passagersErreur: string | null = null;
  passagersTitre = '';
  showTrajetModal = false;
  modeEdition = false;
  trajetEnCours: any = {};
  trajetError: string | null = null;
  trajetEnvoi = false;
  showAvisModal = false;
  avisTrajet: any[] = [];
  avisChargement = false;
  avisErreur: string | null = null;
  avisTitre = '';

  vehicules: Vehicule[] = [];
  conducteurId: number | null = null;

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef,
    private router: Router,
    private suiviService: SuiviService
  ) {}

  ngOnInit(): void {
    const email = localStorage.getItem('email');
    if (email) {
      this.service.user_dataill(email).subscribe({
        next: (userData: any) => {
          this.conducteurId = userData.id;
          if (userData.id) {
            this.chargerVehicules(userData.id);
          }
          this.cdr.detectChanges();
        }
      });
    }
  }

  chargerVehicules(utilisateurId: number): void {
    this.service.getVehiculesByUtilisateur(utilisateurId).subscribe({
      next: (data) => {
        this.vehicules = data;
        this.cdr.detectChanges();
      },
      error: () => {
        this.vehicules = [];
        this.cdr.detectChanges();
      }
    });
  }
  // 👇 AJOUTÉ — ouvre la fenêtre et charge les avis du trajet
  ouvrirAvis(trajet: any): void {
    this.avisTitre = `${trajet.villeDepart} → ${trajet.villeArrivee}`;
    this.avisTrajet = [];
    this.avisErreur = null;
    this.avisChargement = true;
    this.showAvisModal = true;

    this.service.getAvisParTrajet(trajet.id).subscribe({
      next: (data: any[]) => {
        this.avisTrajet = data ?? [];
        this.avisChargement = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('Erreur chargement avis :', err);
        this.avisErreur = 'Impossible de charger les commentaires.';
        this.avisChargement = false;
        this.cdr.detectChanges();
      }
    });
  }

  fermerAvis(): void {
    this.showAvisModal = false;
  }

  // 👇 AJOUTÉ — photo de profil (user.png si absente)
  photoUrl(url: string | null | undefined): string {
    return this.service.getPhotoUrl(url);
  }

  // 👇 AJOUTÉ — ★★★★☆
  etoiles(note: number | null | undefined): string {
    const n = Math.max(0, Math.min(5, Math.round(note ?? 0)));
    return '★'.repeat(n) + '☆'.repeat(5 - n);
  }

  // 👇 AJOUTÉ — note moyenne des avis affichés
  get moyenneAvis(): number {
    if (this.avisTrajet.length === 0) return 0;
    const somme = this.avisTrajet.reduce((s, a) => s + (a.note ?? 0), 0);
    return Math.round((somme / this.avisTrajet.length) * 10) / 10;
  }
  // 👇 Un trajet est "terminé" (donc dans l'Historique, verrouillé)
  // si son statut n'est plus DISPONIBLE, ou si la date d'arrivée est passée
  isTermine(trajet: any): boolean {
    if (trajet.statut && trajet.statut !== 'DISPONIBLE') return true;
    if (trajet.dateArrivee) {
      return new Date(trajet.dateArrivee).getTime() < Date.now();
    }
    return false;
  }

  // ── SUIVI EN DIRECT (jour du trajet) ──
  demarrageSuiviId: number | null = null;
  embarquementOuvert: any = null; // 🎫

  /** Le suivi en direct est proposé le jour du trajet (12 h avant ou après le départ). */
  estJourDuTrajet(trajet: any): boolean {
    if (!trajet?.dateDepart || this.isTermine(trajet)) return false;
    return Math.abs(new Date(trajet.dateDepart).getTime() - Date.now()) <= 12 * 3600 * 1000;
  }

  suiviEnCours(trajet: any): boolean {
    return this.suiviService.partageEnCours?.trajetId === trajet.id;
  }

  async demarrerSuivi(trajet: any): Promise<void> {
    if (this.demarrageSuiviId) return;
    if (this.suiviService.partageEnCours && !this.suiviEnCours(trajet)) {
      alert('Vous partagez déjà votre position pour un autre trajet. Terminez-le d\'abord.');
      return;
    }
    this.demarrageSuiviId = trajet.id;
    this.cdr.detectChanges();
    try {
      await this.suiviService.demarrerPartage(trajet);
    } catch (e: any) {
      alert(e?.error?.message || e?.message || 'Impossible de démarrer le suivi.');
    }
    this.demarrageSuiviId = null;
    this.cdr.detectChanges();
  }

  private correspondRecherche(t: any): boolean {
    return (
      t.villeDepart.toLowerCase().includes(this.rechercheDepart.toLowerCase()) &&
      t.villeArrivee.toLowerCase().includes(this.rechercheArrivee.toLowerCase())
    );
  }

  get trajetsDisponibles(): any[] {
    return this.mesTrajets.filter(t => !this.isTermine(t) && this.correspondRecherche(t));
  }

  get trajetsHistorique(): any[] {
    return this.mesTrajets.filter(t => this.isTermine(t) && this.correspondRecherche(t));
  }

  // 👇 Liste affichée dans le template, selon l'onglet actif
  get trajetsFiltres(): any[] {
    return this.activeTab === 'disponibles' ? this.trajetsDisponibles : this.trajetsHistorique;
  }

  get countDisponibles(): number {
    return this.mesTrajets.filter(t => !this.isTermine(t)).length;
  }

  get countHistorique(): number {
    return this.mesTrajets.filter(t => this.isTermine(t)).length;
  }

  get countTotal(): number {
    return this.mesTrajets.length;
  }

  setTab(tab: 'disponibles' | 'historique'): void {
    this.activeTab = tab;
  }

  reset(): void {
    this.rechercheDepart = '';
    this.rechercheArrivee = '';
  }

  private toDatetimeLocal(iso: string): string {
    if (!iso) return '';
    return iso.substring(0, 16);
  }

  ouvrirAjoutTrajet(): void {
    this.ajouterTrajetDemande.emit();
  }

  ouvrirModifierTrajet(trajet: any): void {
    // 👇 Sécurité : impossible de modifier un trajet terminé
    if (this.isTermine(trajet)) return;

    this.modeEdition = true;
    this.trajetEnCours = {
      id: trajet.id,
      villeDepart: trajet.villeDepart,
      villeArrivee: trajet.villeArrivee,
      dateDepart: this.toDatetimeLocal(trajet.dateDepart),
      dateArrivee: this.toDatetimeLocal(trajet.dateArrivee),
      prixParPlace: trajet.prixParPlace,
      placesDisponibles: trajet.placesDisponibles,
      statut: trajet.statut,
      description: trajet.description
    };
    this.trajetError = null;
    this.showTrajetModal = true;
  }

  fermerTrajetModal(): void {
    this.showTrajetModal = false;
  }

  validerTrajet(): void {
    this.trajetEnvoi = true;
    this.trajetError = null;

    if (this.modeEdition && this.trajetEnCours.id) {
      const payload: TrajetUpdateRequest = {
        villeDepart: this.trajetEnCours.villeDepart,
        villeArrivee: this.trajetEnCours.villeArrivee,
        dateDepart: this.trajetEnCours.dateDepart,
        dateArrivee: this.trajetEnCours.dateArrivee,
        prixParPlace: this.trajetEnCours.prixParPlace,
        placesDisponibles: this.trajetEnCours.placesDisponibles,
        description: this.trajetEnCours.description,
        statut: this.trajetEnCours.statut
      };

      this.service.modifierTrajet(this.trajetEnCours.id, payload).subscribe({
        next: (updated) => {
          const index = this.mesTrajets.findIndex(t => t.id === updated.id);
          if (index !== -1) this.mesTrajets[index] = updated;
          this.trajetEnvoi = false;
          this.showTrajetModal = false;
          this.trajetsChanged.emit();
          this.cdr.detectChanges();

          this.notifierPassagers(
            updated.id,
            'TRAJET_MODIFIE',
            `Le trajet ${updated.villeDepart} → ${updated.villeArrivee} a été modifié.`
          );
        },
        error: (err) => {
          this.trajetEnvoi = false;
          this.trajetError = err.error?.message || 'Erreur lors de la modification.';
          this.cdr.detectChanges();
        }
      });

    } else {
      if (!this.conducteurId) {
        this.trajetError = 'Impossible de récupérer votre identifiant.';
        this.trajetEnvoi = false;
        return;
      }

      const payload: TrajetCreateRequest = {
        villeDepart: this.trajetEnCours.villeDepart,
        villeArrivee: this.trajetEnCours.villeArrivee,
        dateDepart: this.trajetEnCours.dateDepart,
        dateArrivee: this.trajetEnCours.dateArrivee,
        prixParPlace: this.trajetEnCours.prixParPlace,
        placesDisponibles: this.trajetEnCours.placesDisponibles,
        statut: this.trajetEnCours.statut,
        description: this.trajetEnCours.description,
        conducteurId: this.conducteurId,
        vehiculeId: this.trajetEnCours.vehiculeId
      };

      this.service.creerTrajet(payload).subscribe({
        next: (cree) => {
          this.mesTrajets.push(cree);
          this.trajetEnvoi = false;
          this.showTrajetModal = false;
          this.trajetsChanged.emit();
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.trajetEnvoi = false;
          this.trajetError = err.error?.message || "Erreur lors de l'ajout.";
          this.cdr.detectChanges();
        }
      });
    }
  }

  supprimerTrajet(trajet: any): void {
    // 👇 Sécurité : impossible de supprimer un trajet terminé
    if (this.isTermine(trajet)) return;

    const confirmation = confirm(`Supprimer le trajet ${trajet.villeDepart} → ${trajet.villeArrivee} ?`);
    if (!confirmation) return;

    this.notifierPassagers(
      trajet.id,
      'TRAJET_ANNULE',
      `Le trajet ${trajet.villeDepart} → ${trajet.villeArrivee} a été annulé.`
    );

    this.service.supprimerTrajet(trajet.id).subscribe({
      next: () => {
        this.mesTrajets = this.mesTrajets.filter(t => t.id !== trajet.id);
        this.trajetsChanged.emit();
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('Erreur suppression trajet :', err);
        alert(err.error?.message || 'Impossible de supprimer ce trajet.');
      }
    });
  }

  notifierPassagers(trajetId: number, type: string, message: string): void {
    this.service.getReservationsByTrajet(trajetId).subscribe({
      next: (reservations: any[]) => {
        reservations.forEach(r => {
          this.service.creerNotification({
            destinataireId: r.passager.id,
            trajetId: trajetId,
            type: type,
            message: message
          }).subscribe({
            next: () => console.log('✅ Notification envoyée à', r.passager.id),
            error: (err) => console.error('❌ Erreur notif:', err)
          });
        });
      },
      error: (err) => console.error('❌ Erreur réservations:', err)
    });
  }
    // 👇 AJOUTÉ — ouvre la fenêtre et charge les passagers du trajet
    ouvrirPassagers(trajet: any): void {
      this.passagersTitre = `${trajet.villeDepart} → ${trajet.villeArrivee}`;
      this.passagers = [];
      this.passagersErreur = null;
      this.passagersChargement = true;
      this.showPassagersModal = true;
  
      this.service.getReservationsByTrajet(trajet.id).subscribe({
        next: (reservations: any[]) => {
          // uniquement les réservations confirmées = passagers qui ont participé
          this.passagers = (reservations ?? []).filter(
            r => r.passager && String(r.statut).toUpperCase() === 'CONFIRME'
          );
          this.passagersChargement = false;
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          console.error('Erreur chargement passagers :', err.status, err.error);
          this.passagersErreur = 'Impossible de charger la liste des passagers.';
          this.passagersChargement = false;
          this.cdr.detectChanges();
        }
      });
    }
  
    fermerPassagers(): void {
      this.showPassagersModal = false;
    }
  
    // 👇 AJOUTÉ — total des places réservées
    get totalPlacesPassagers(): number {
      return this.passagers.reduce((s, r) => s + (r.nombrePlaces ?? 1), 0);
    }
}