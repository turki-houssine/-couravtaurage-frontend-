import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

/**
 * Politique de confidentialité (page publique, adresse fixe /confidentialite).
 * Google la demande pour publier l'application OAuth utilisée pour envoyer les emails.
 */
@Component({
  selector: 'app-confidentialite',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './confidentialite.html',
  styleUrl: './confidentialite.css',
})
export class ConfidentialiteComponent {
  readonly miseAJour = '19 décembre 2026';
  readonly emailContact = 'houssineturki45@gmail.com';
}
