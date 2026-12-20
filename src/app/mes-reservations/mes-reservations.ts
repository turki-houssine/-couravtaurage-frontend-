import { Component, OnInit, OnChanges, OnDestroy, SimpleChanges, Input, Output, EventEmitter, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Service } from '../service/service';
import { SuiviCarteComponent } from '../suivi-carte/suivi-carte';
import { BilletComponent } from '../billet/billet';


interface ReservationAffichee {
  id: number;
  nombrePlaces: number;
  statut: string;
  dateReservation: string;
  annulePourNonReponse?: boolean;

  // 👇 Champs aplatis (correspondent au ReservationDto du backend)
  trajetId?: number;
  villeDepart?: string;
  villeArrivee?: string;
  dateDepart?: string;
  conducteurNom?: string;
  conducteurPrenom?: string;
  conducteurId?: number;
  abonnementId?: string; // 🔁 réservée avec d'autres dates (abonnement)
  codeEmbarquement?: string; // 🎫 billet
  embarque?: boolean;

  // 👇 À AJOUTER côté backend dans ReservationDto pour afficher le total
  montant?: number;

  // 👇 À AJOUTER côté backend dans ReservationDto pour préremplir/afficher l'avis existant
  avisId?: number;
  avisNote?: number;
  avisCommentaire?: string;
}

type Onglet = 'attente' | 'confirmees' | 'completees' | 'annulees';

interface AvisSoumis {
  avisId?: number;
  note: number;
  commentaire: string;
}

@Component({
  selector: 'app-mes-reservations',
  standalone: true,
  imports: [CommonModule, FormsModule, SuiviCarteComponent, BilletComponent],
  templateUrl: './mes-reservations.html',
  styleUrl: './mes-reservations.css',
})
export class MesReservations implements OnInit, OnChanges, OnDestroy {
  @Input() passagerId: number | null = null;

  // 👇 Émis quand l'utilisateur clique sur "Retour" — écoute-le dans le parent si besoin
  @Output() retourClick = new EventEmitter<void>();

  toutesLesReservations: ReservationAffichee[] = [];
  billetOuvert: ReservationAffichee | null = null; // 🎫
  chargement = false;
  erreur = '';
  ongletActif: Onglet = 'attente';

  private dejaCharge = false;
  private ongletInitialise = false;
  private subscription?: Subscription;

  // ── SUIVI DU CONDUCTEUR EN DIRECT ──
  trajetSuiviId: number | null = null;

  /** « Suivre le conducteur » : réservation confirmée, le jour du trajet (±12 h). */
  peutSuivre(r: ReservationAffichee): boolean {
    if (r.statut !== 'CONFIRME' || !r.trajetId || !r.dateDepart) return false;
    return Math.abs(new Date(r.dateDepart).getTime() - Date.now()) <= 12 * 3600 * 1000;
  }

  ouvrirSuivi(r: ReservationAffichee): void {
    this.trajetSuiviId = r.trajetId ?? null;
  }

  // ── ANNULATION ──
  annulationEnCoursId: number | null = null;
  erreurAnnulation = '';

  // ── AVIS ──
  avisEnCours: ReservationAffichee | null = null;
  modeEditionAvis = false;
  noteAvis = 5;
  // ⭐ Avis détaillé (facultatif)
  criteresAvis = [
    { cle: 'notePonctualite', label: '⏰ Ponctualité' },
    { cle: 'noteConduite', label: '🚗 Conduite' },
    { cle: 'noteProprete', label: '✨ Propreté du véhicule' },
  ] as const;
  notesCriteres: Record<string, number> = { notePonctualite: 0, noteConduite: 0, noteProprete: 0 };

  definirNoteCritere(cle: string, n: number): void {
    // Un 2e clic sur la même étoile retire la note
    this.notesCriteres[cle] = this.notesCriteres[cle] === n ? 0 : n;
  }

  private criteresPourEnvoi(): { notePonctualite?: number; noteConduite?: number; noteProprete?: number } {
    const r: any = {};
    for (const c of this.criteresAvis) {
      if (this.notesCriteres[c.cle] > 0) r[c.cle] = this.notesCriteres[c.cle];
    }
    return r;
  }
  commentaireAvis = '';
  envoiAvisEnCours = false;
  erreurAvis = '';
  avisEnvoyes = new Map<number, AvisSoumis>(); // id réservation -> avis soumis (note + commentaire)

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    if (!this.dejaCharge) {
      this.tenterChargement();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['passagerId']) {
      this.dejaCharge = true;
      this.tenterChargement();
    }
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  private tenterChargement(): void {
    if (!this.passagerId) {
      this.erreur = 'Utilisateur non identifié. Veuillez vous reconnecter.';
      return;
    }
    this.erreur = '';
    this.chargerReservations(this.passagerId);
  }

  chargerReservations(passagerId: number): void {
    this.chargement = true;
    this.erreur = '';

    this.subscription?.unsubscribe();

    this.subscription = this.service.getReservationsByPassager(passagerId).subscribe({
      next: (data) => {
        this.toutesLesReservations = [...data].sort(
          (a, b) => new Date(b.dateReservation).getTime() - new Date(a.dateReservation).getTime()
        );

        this.initialiserAvisExistants();
        this.selectionnerOngletParDefaut();
        this.chargement = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('❌ [chargerReservations] Erreur HTTP lors du chargement des réservations', err);
        this.erreur = 'Impossible de charger vos réservations.';
        this.chargement = false;
        this.cdr.detectChanges();
      },
    });
  }

  // Reconstitue la map des avis déjà envoyés à partir des données renvoyées par le backend

  private selectionnerOngletParDefaut(): void {
    if (this.ongletInitialise) {
      return;
    }
    this.ongletInitialise = true;

    if (this.reservationsEnAttente.length > 0) {
      this.ongletActif = 'attente';
    } else if (this.reservationsConfirmees.length > 0) {
      this.ongletActif = 'confirmees';
    } else if (this.reservationsCompletees.length > 0) {
      this.ongletActif = 'completees';
    } else if (this.reservationsAnnulees.length > 0) {
      this.ongletActif = 'annulees';
    }
  }

  get reservationsEnAttente(): ReservationAffichee[] {
    return this.toutesLesReservations.filter((r) => r.statut === 'EN_ATTENTE');
  }

  get reservationsConfirmees(): ReservationAffichee[] {
    return this.toutesLesReservations.filter((r) => r.statut === 'CONFIRME');
  }

  get reservationsCompletees(): ReservationAffichee[] {
    return this.toutesLesReservations.filter((r) => r.statut === 'TERMINE');
  }

  get reservationsAnnulees(): ReservationAffichee[] {
    return this.toutesLesReservations.filter((r) => r.statut === 'ANNULE');
  }

  // Liste affichée dans la grille selon l'onglet actif
  get reservationsAffichees(): ReservationAffichee[] {
    switch (this.ongletActif) {
      case 'attente':
        return this.reservationsEnAttente;
      case 'confirmees':
        return this.reservationsConfirmees;
      case 'completees':
        return this.reservationsCompletees;
      case 'annulees':
        return this.reservationsAnnulees;
    }
  }

  get messageEtatVide(): string {
    switch (this.ongletActif) {
      case 'attente':
        return 'Aucune réservation en attente.';
      case 'confirmees':
        return 'Aucune réservation confirmée.';
      case 'completees':
        return 'Aucune réservation complétée.';
      case 'annulees':
        return 'Aucune réservation annulée.';
    }
  }

  changerOnglet(onglet: Onglet): void {
    this.ongletActif = onglet;
  }

  retour(): void {
    this.retourClick.emit();
    // Repli par défaut si le parent n'écoute pas retourClick
    this.service.showAccueil();
  }

  libelleStatut(statut: string): string {
    switch (statut) {
      case 'EN_ATTENTE':
        return 'En attente';
      case 'CONFIRME':
        return 'Confirmée';
      case 'TERMINE':
        return 'Complétée';
      case 'ANNULE':
        return 'Annulée';
      default:
        return statut;
    }
  }

  classeBadge(statut: string): string {
    switch (statut) {
      case 'EN_ATTENTE':
        return 'badge-attente';
      case 'CONFIRME':
        return 'badge-confirmee';
      case 'TERMINE':
        return 'badge-completee';
      case 'ANNULE':
        return 'badge-annulee';
      default:
        return '';
    }
  }

  libelleDate(r: ReservationAffichee): string {
    switch (r.statut) {
      case 'TERMINE':
        return 'Trajet effectué le';
      case 'ANNULE':
        return 'Départ prévu le';
      default:
        return 'Départ le';
    }
  }

  motifAnnulation(r: ReservationAffichee): string | null {
    if (r.statut !== 'ANNULE') {
      return null;
    }
    if (r.annulePourNonReponse) {
      return 'Annulée automatiquement : le conducteur n\'a pas répondu avant le départ du trajet.';
    }
    return 'Annulée par le passager.';
  }

  // ══════════════════════════════════════
  // ── ANNULATION D'UNE RÉSERVATION EN ATTENTE ──
  // ══════════════════════════════════════

  /** ↩️ Une place confirmée peut être annulée tant que le trajet n'a pas commencé. */
  peutAnnulerConfirmee(r: ReservationAffichee): boolean {
    return r.statut === 'CONFIRME' && !!r.dateDepart && new Date(r.dateDepart).getTime() > Date.now();
  }

  annulerReservation(r: ReservationAffichee): void {
    if (!this.passagerId) {
      return;
    }
    const confirmation = window.confirm(
      r.statut === 'CONFIRME'
        ? `Annuler votre place confirmée pour ${r.villeDepart} → ${r.villeArrivee} ?\n\nLe conducteur sera prévenu tout de suite et l'annulation sera comptée sur votre profil.`
        : `Voulez-vous vraiment annuler votre réservation pour ${r.villeDepart} → ${r.villeArrivee} ?`
    );
    if (!confirmation) {
      return;
    }

    this.erreurAnnulation = '';
    this.annulationEnCoursId = r.id;

    this.service.annulerReservationPassager(this.passagerId, r.id).subscribe({
      next: () => {
        if (r.statut === 'CONFIRME') {
          r.statut = 'ANNULE';
        } else {
          this.toutesLesReservations = this.toutesLesReservations.filter((res) => res.id !== r.id);
        }
        this.annulationEnCoursId = null;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('❌ [annulerReservation] Erreur lors de l\'annulation', err);
        this.erreurAnnulation = err?.error?.message ?? 'Impossible d\'annuler cette réservation. Réessayez.';
        this.annulationEnCoursId = null;
        this.cdr.detectChanges();
      },
    });
  }

  // ══════════════════════════════════════
  // ── AVIS SUR UN TRAJET COMPLÉTÉ ──
  // ══════════════════════════════════════

  avisDejaEnvoye(r: ReservationAffichee): boolean {
    return this.avisEnvoyes.has(r.id);
  }

  avisDe(r: ReservationAffichee): AvisSoumis | undefined {
    return this.avisEnvoyes.get(r.id);
  }

  // tableau [1,2,3,4,5] pratique pour *ngFor des étoiles en lecture seule
  etoilesPleines(note: number): number[] {
    return [1, 2, 3, 4, 5].filter((n) => n <= note);
  }

  ouvrirFormulaireAvis(r: ReservationAffichee): void {
    const existant = this.avisEnvoyes.get(r.id);
    this.modeEditionAvis = !!existant;
    this.avisEnCours = r;
    this.noteAvis = existant?.note ?? 5;
    this.commentaireAvis = existant?.commentaire ?? '';
    this.notesCriteres = { notePonctualite: 0, noteConduite: 0, noteProprete: 0 };
    this.erreurAvis = '';
  }

  fermerFormulaireAvis(): void {
    this.avisEnCours = null;
    this.modeEditionAvis = false;
    this.erreurAvis = '';
  }

  definirNote(n: number): void {
    this.noteAvis = n;
  }

  soumettreAvis(): void {
    if (!this.passagerId || !this.avisEnCours) {
      return;
    }

    const reservationCible = this.avisEnCours;
    const conducteurId = reservationCible.conducteurId;

    if (!conducteurId) {
      this.erreurAvis = 'Impossible d\'identifier le conducteur pour cet avis.';
      return;
    }
    if (!this.commentaireAvis.trim()) {
      this.erreurAvis = 'Veuillez ajouter un commentaire.';
      return;
    }

    this.envoiAvisEnCours = true;
    this.erreurAvis = '';

    const existant = this.avisEnvoyes.get(reservationCible.id);

    // 👇 avis est la réponse de l'API (AvisDto) : on récupère son id pour
    // pouvoir appeler modifierAvis() directement au prochain clic, sans recharger la page
    const surSucces = (avis: any) => {
      this.avisEnvoyes.set(reservationCible.id, {
        avisId: existant?.avisId ?? avis?.id,
        note: this.noteAvis,
        commentaire: this.commentaireAvis.trim(),
      });
      this.envoiAvisEnCours = false;
      this.avisEnCours = null;
      this.modeEditionAvis = false;
      this.cdr.detectChanges();
    };

    const surErreur = (err: any) => {
      console.error('❌ [soumettreAvis] Erreur lors de l\'envoi de l\'avis', err);
      this.erreurAvis = 'Impossible d\'envoyer votre avis. Réessayez.';
      this.envoiAvisEnCours = false;
      this.cdr.detectChanges();
    };

    if (this.modeEditionAvis && existant?.avisId) {
      // 👇 Nécessite la méthode modifierAvis() dans service.ts
      this.service.modifierAvis(existant.avisId, {
        note: this.noteAvis,
        commentaire: this.commentaireAvis.trim(),
        ...this.criteresPourEnvoi(),
      }).subscribe({ next: surSucces, error: surErreur });
    } else {
      this.service.creerAvis({
        auteurId: this.passagerId,
        destinataireId: conducteurId,
        trajetId: reservationCible.trajetId,
        note: this.noteAvis,
        commentaire: this.commentaireAvis.trim(),
        ...this.criteresPourEnvoi(),
      }).subscribe({ next: surSucces, error: surErreur });
    }
  }
  private initialiserAvisExistants(): void {
    this.avisEnvoyes.clear();
    for (const r of this.toutesLesReservations) {
      if (r.statut === 'TERMINE' && r.avisNote != null) {  // 👈 si avisNote est absent/null en backend, l'avis "disparaît" au reload
        this.avisEnvoyes.set(r.id, {
          avisId: r.avisId,
          note: r.avisNote,
          commentaire: r.avisCommentaire ?? '',
        });
      }
    }
  }
}