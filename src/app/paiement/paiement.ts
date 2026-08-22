import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Service } from '../service/service'; // 👈 adapte le chemin selon l'emplacement réel
import {
  Paiement as PaiementModel,
  PaiementRequest,
  MethodePaiement,
} from '../paiement'; // 👈 adapte le chemin vers ton fichier de modèle

/** Une ligne de paiement transmise depuis le panier (checkout). */
interface LigneAPayer {
  reservationId: number;
  trajetId: number;
  montant: number;
  villeDepart?: string;
  villeArrivee?: string;
  nomConducteur?: string;
}

/** Résultat individuel d'une tentative de paiement en mode groupé. */
interface ResultatLigne {
  reservationId: number;
  ok: boolean;
  message: string;
}

@Component({
  selector: 'app-paiement',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './paiement.html',
  styleUrl: './paiement.css',
})
export class Paiement implements OnInit {
  // ── État historique ──
  paiements: PaiementModel[] = [];
  chargement = false;
  erreur = '';
  succes = '';
  utilisateurId = 0;

  // ── Formulaire de création libre (hors panier) ──
  nouveauMontant: number | null = null;
  nouvelleMethode: MethodePaiement = 'CARTE_BANCAIRE';
  trajetIdPourPaiement?: number;

  methodesDisponibles: MethodePaiement[] = [
    'CARTE_BANCAIRE',
    'ESPECES',
    'VIREMENT',
    'PORTEFEUILLE',
  ];

  // ── Checkout venant du panier ──
  modeCheckout: 'unique' | 'groupe' | null = null;
  lignesAPayer: LigneAPayer[] = [];
  paiementEnCours = false;
  resultatsPaiement: ResultatLigne[] = [];

  constructor(
    private service: Service,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    // 👇 Récupère les données du panier transmises via le service (plus de router.state)
    const checkout = this.service.getCheckoutData();

    if (checkout) {
      this.modeCheckout = checkout.mode;
      this.lignesAPayer = checkout.items;
      this.nouvelleMethode = checkout.methode as MethodePaiement;
      this.utilisateurId = checkout.utilisateurId;
    }

    // 👇 Fallback : utilisateur connecté partagé par HomeDetaill via le service
    if (!this.utilisateurId) {
      const u = this.service.getUtilisateurConnecte();
      this.utilisateurId = u?.id ?? 0;
    }

    if (!this.utilisateurId) {
      this.erreur = 'Utilisateur non identifié. Veuillez vous reconnecter.';
      this.cdr.detectChanges();
      return;
    }

    // En mode checkout, on affiche d'abord le récapitulatif ;
    // l'historique se charge quand même en tâche de fond pour être prêt après paiement.
    this.chargerPaiements();
    this.cdr.detectChanges();
  }

  get totalCheckout(): number {
    return this.lignesAPayer.reduce((somme, ligne) => somme + ligne.montant, 0);
  }

  resultatPour(reservationId: number): ResultatLigne | undefined {
    return this.resultatsPaiement.find((r) => r.reservationId === reservationId);
  }

  // ── Confirmation du paiement venant du panier (unique ou groupé) ──
  confirmerCheckout(): void {
    if (this.lignesAPayer.length === 0 || this.paiementEnCours) return;

    this.erreur = '';
    this.succes = '';
    this.paiementEnCours = true;
    this.resultatsPaiement = [];
    this.cdr.detectChanges();

    const aTraiter = [...this.lignesAPayer];

    const suivant = (index: number): void => {
      if (index >= aTraiter.length) {
        this.paiementEnCours = false;
        const reussites = this.resultatsPaiement.filter((r) => r.ok).length;
        const echecs = this.resultatsPaiement.length - reussites;

        if (echecs === 0) {
          this.succes = `${reussites} paiement(s) effectué(s) avec succès.`;
          this.lignesAPayer = [];
          this.service.clearCheckoutData();
          setTimeout(() => this.service.setActiveView('panier'), 1800);
        } else if (reussites === 0) {
          this.erreur = `Les ${echecs} paiement(s) ont échoué. Vérifiez vos informations et réessayez.`;
        } else {
          this.erreur = `${echecs} paiement(s) sur ${aTraiter.length} ont échoué. Vous pouvez réessayer ci-dessous.`;
          // On ne garde que les lignes en échec pour un nouvel essai
          this.lignesAPayer = aTraiter.filter(
            (l) => !this.resultatsPaiement.find((r) => r.reservationId === l.reservationId && r.ok)
          );
        }
        this.cdr.detectChanges();
        return;
      }

      const ligne = aTraiter[index];
      const requete: PaiementRequest = {
        utilisateurId: this.utilisateurId,
        trajetId: ligne.trajetId,
        montant: ligne.montant,
        methode: this.nouvelleMethode,
      };

      this.service.creerPaiement(requete).subscribe({
        next: (paiement) => {
          this.resultatsPaiement.push({
            reservationId: ligne.reservationId,
            ok: true,
            message: `Réf: ${paiement.referenceTransaction}`,
          });
          this.paiements.unshift(paiement);
          this.cdr.detectChanges();
          suivant(index + 1);
        },
        error: (err) => {
          console.error(`Erreur paiement réservation #${ligne.reservationId}`, err);
          this.resultatsPaiement.push({
            reservationId: ligne.reservationId,
            ok: false,
            message: 'Échec du paiement.',
          });
          this.cdr.detectChanges();
          suivant(index + 1);
        },
      });
    };

    suivant(0);
  }

  annulerCheckout(): void {
    this.service.clearCheckoutData();
    this.service.setActiveView('panier');
  }

  // ── Historique ──
  chargerPaiements(): void {
    this.chargement = true;
    this.cdr.detectChanges();

    this.service.getPaiementsByUtilisateur(this.utilisateurId).subscribe({
      next: (data) => {
        this.paiements = [...data].sort(
          (a, b) => new Date(b.datePaiement).getTime() - new Date(a.datePaiement).getTime()
        );
        this.chargement = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Erreur lors du chargement des paiements', err);
        if (!this.modeCheckout) {
          this.erreur = "Impossible de charger l'historique des paiements.";
        }
        this.chargement = false;
        this.cdr.detectChanges();
      },
    });
  }

  // ── Création d'un paiement libre (hors panier) ──
  creerPaiement(): void {
    this.erreur = '';
    this.succes = '';

    if (!this.nouveauMontant || this.nouveauMontant <= 0) {
      this.erreur = 'Veuillez saisir un montant valide.';
      this.cdr.detectChanges();
      return;
    }

    const requete: PaiementRequest = {
      utilisateurId: this.utilisateurId,
      trajetId: this.trajetIdPourPaiement,
      montant: this.nouveauMontant,
      methode: this.nouvelleMethode,
    };

    this.chargement = true;
    this.cdr.detectChanges();

    this.service.creerPaiement(requete).subscribe({
      next: (paiement) => {
        this.succes = `Paiement de ${paiement.montant} DT effectué avec succès (réf: ${paiement.referenceTransaction}).`;
        this.paiements.unshift(paiement);
        this.nouveauMontant = null;
        this.trajetIdPourPaiement = undefined;
        this.chargement = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Erreur lors de la création du paiement', err);
        this.erreur = 'Le paiement a échoué. Veuillez réessayer.';
        this.chargement = false;
        this.cdr.detectChanges();
      },
    });
  }

  // ── Remboursement ──
  demanderRemboursement(paiement: PaiementModel): void {
    if (paiement.statut !== 'REUSSI') {
      this.erreur = 'Seuls les paiements réussis peuvent être remboursés.';
      this.cdr.detectChanges();
      return;
    }

    const confirmation = confirm(`Confirmer le remboursement de ${paiement.montant} DT ?`);
    if (!confirmation) return;

    this.chargement = true;
    this.erreur = '';
    this.succes = '';
    this.cdr.detectChanges();

    this.service.rembourserPaiement(paiement.id).subscribe({
      next: (paiementMisAJour) => {
        const index = this.paiements.findIndex((p) => p.id === paiementMisAJour.id);
        if (index !== -1) {
          this.paiements[index] = paiementMisAJour;
        }
        this.succes = 'Remboursement effectué avec succès.';
        this.chargement = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Erreur lors du remboursement', err);
        this.erreur = 'Le remboursement a échoué.';
        this.chargement = false;
        this.cdr.detectChanges();
      },
    });
  }

  // ── Helpers d'affichage ──
  libelleStatut(statut: string): string {
    switch (statut) {
      case 'EN_ATTENTE': return 'En attente';
      case 'REUSSI': return 'Réussi';
      case 'ECHOUE': return 'Échoué';
      case 'REMBOURSE': return 'Remboursé';
      default: return statut;
    }
  }

  libelleMethode(methode: string): string {
    switch (methode) {
      case 'CARTE_BANCAIRE': return 'Carte bancaire';
      case 'ESPECES': return 'Espèces';
      case 'VIREMENT': return 'Virement';
      case 'PORTEFEUILLE': return 'Portefeuille';
      default: return methode;
    }
  }

  classeStatut(statut: string): string {
    switch (statut) {
      case 'REUSSI': return 'statut-reussi';
      case 'EN_ATTENTE': return 'statut-attente';
      case 'ECHOUE': return 'statut-echoue';
      case 'REMBOURSE': return 'statut-rembourse';
      default: return '';
    }
  }
}