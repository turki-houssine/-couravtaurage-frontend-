import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Service } from '../service/service'; // adapte le chemin

@Component({
  selector: 'app-donnees',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './donnees.html',
  styleUrls: ['./donnees.css']
})
export class DonneesComponent implements OnInit {

  chargementDonnees = false;
  chargementExport = false;
  chargementSuppression = false;
  donneesUtilisateur: any = null;
  afficherModalDonnees = false;

  faqOuverte: number | null = 0;
  faq = [
    {
      question: 'Mes coordonnées sont-elles visibles par tous ?',
      reponse: "Non. Votre numéro de téléphone n'est communiqué au conducteur ou au passager qu'une fois la réservation confirmée, et uniquement pour organiser le trajet."
    },
    {
      question: 'Vendez-vous mes données à des tiers ?',
      reponse: 'Non, jamais. Vos données ne sont utilisées que pour faire fonctionner le service de covoiturage.'
    },
    {
      question: 'Où sont hébergées mes données ?',
      reponse: 'Vos données sont hébergées sur des serveurs sécurisés dédiés à Covoiturage TN.'
    },
    {
      question: 'Combien de temps gardez-vous un compte inactif ?',
      reponse: 'Un compte inactif est conservé selon les durées indiquées ci-dessus, puis supprimé ou anonymisé.'
    }
  ];

  constructor(
    private service: Service,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {}

  retour(): void {
    this.router.navigate(['/']);
  }

  toggleFaq(index: number): void {
    this.faqOuverte = this.faqOuverte === index ? null : index;
  }

  voirMesDonnees(): void {
    this.chargementDonnees = true;
    this.service.getMesDonnees().subscribe({
      next: (data) => {
        this.donneesUtilisateur = data;
        this.afficherModalDonnees = true;
        this.chargementDonnees = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.chargementDonnees = false;
        this.cdr.detectChanges();
      }
    });
  }

  fermerModal(): void {
    this.afficherModalDonnees = false;
  }

  exporterJson(): void {
    this.chargementExport = true;
    this.service.exporterMesDonnees().subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'mes-donnees-courvoiturage.json';
        a.click();
        window.URL.revokeObjectURL(url);
        this.chargementExport = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.chargementExport = false;
        this.cdr.detectChanges();
      }
    });
  }

  supprimerCompte(): void {
    const confirmation = confirm(
      'Êtes-vous sûr de vouloir désactiver votre compte ? Vous ne pourrez plus vous connecter tant que vous n\'aurez pas contacté le support.'
    );
    if (!confirmation) return;

    this.chargementSuppression = true;
    this.service.supprimerMonCompte().subscribe({
      next: () => {
        this.chargementSuppression = false;
        localStorage.clear();
        this.router.navigate(['/login']);
      },
      error: () => {
        this.chargementSuppression = false;
        this.cdr.detectChanges();
      }
    });
  }

  gererCookies(): void {
    this.router.navigate(['/cookies']);
  }

  contacter(): void {
    this.router.navigate(['/contact']);
  }
}