import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Service } from '../service/service';
import { NavbarComponent } from '../navbar/navbar';
import { ContactRequest } from '../contact-request';
import { ContactInfoResponse } from '../contact-info-response';
import { Utilisateur } from '../utilisateur';

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NavbarComponent],
  templateUrl: './contact.html',
  styleUrl: './contact.css',
})
export class Contact implements OnInit {
  // 👇 doit correspondre aux valeurs attendues par le backend (champ "sujet")
  sujets: string[] = ['Réservation', 'Trajet publié', 'Paiement', 'Signalement', 'Autre'];

  formulaire: ContactRequest = {
    prenom: '',
    nom: '',
    email: '',
    telephone: '',
    sujet: '',
    message: ''
  };

  utilisateurConnecte: Utilisateur | null = null;
  estConnecte = false;

  coordonnees: ContactInfoResponse | null = null;
  loadingCoordonnees = true;

  envoiEnCours = false;
  envoiReussi = false;
  erreur: string | null = null;

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef,
    private location: Location
  ) {}

  ngOnInit(): void {
    this.chargerCoordonnees();
    this.preremplirDepuisUtilisateurConnecte();
  }

  retour(): void {
    this.location.back();
  }

  selectionnerSujet(sujet: string): void {
    this.formulaire.sujet = sujet;
  }

  private preremplirDepuisUtilisateurConnecte(): void {
    const email = localStorage.getItem('email');
    if (!email) {
      this.estConnecte = false;
      return;
    }

    this.service.user_dataill(email).subscribe({
      next: (user: Utilisateur) => {
        this.utilisateurConnecte = user;
        this.estConnecte = true;
        this.formulaire.prenom = user.prenom ?? '';
        this.formulaire.nom = user.nom ?? '';
        this.formulaire.email = user.email ?? '';
        this.formulaire.telephone = user.telephone ?? '';
        this.cdr.detectChanges();
      },
      error: () => {
        this.estConnecte = false;
        this.cdr.detectChanges();
      }
    });
  }

  chargerCoordonnees(): void {
    this.loadingCoordonnees = true;
    this.service.getCoordonneesContact().subscribe({
      next: (data: ContactInfoResponse) => {
        this.coordonnees = data;
        this.loadingCoordonnees = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('Erreur chargement coordonnées:', err);
        this.loadingCoordonnees = false;
        this.cdr.detectChanges();
      }
    });
  }

  envoyerFormulaire(): void {
    this.erreur = null;

    if (!this.estConnecte) {
      this.erreur = 'Vous devez être connecté pour envoyer un message.';
      return;
    }

    if (
      !this.formulaire.prenom?.trim() ||
      !this.formulaire.nom?.trim() ||
      !this.formulaire.email?.trim() ||
      !this.formulaire.sujet?.trim() ||
      !this.formulaire.message?.trim()
    ) {
      this.erreur = 'Merci de remplir tous les champs obligatoires.';
      return;
    }

    this.envoiEnCours = true;
    this.envoiReussi = false;
    this.cdr.detectChanges();

    this.service.envoyerMessageContact(this.formulaire).subscribe({
      next: () => {
        this.envoiEnCours = false;
        this.envoiReussi = true;
        // On garde nom/prénom/email/téléphone préremplis, on vide juste sujet + message
        this.formulaire.sujet = '';
        this.formulaire.message = '';
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('Erreur envoi message contact:', err);
        this.envoiEnCours = false;
        this.erreur = err.error?.message || "Erreur lors de l'envoi du message. Réessayez plus tard.";
        this.cdr.detectChanges();
      }
    });
  }
}