import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RouterModule } from '@angular/router';
import { Service } from '../service/service';

@Component({
  selector: 'app-forgot-password-component',
  standalone: true,
  imports: [CommonModule, FormsModule,RouterModule],
  templateUrl: './forgot-password-component.html',
  styleUrl: './forgot-password-component.css',
})
export class ForgotPasswordComponent implements OnInit {
  email: string = '';
  loading: boolean = false;
  message: string | null = null;
  error: string | null = null;

  // 👇 NOUVEAU : captcha
  captchaCode: string = '';
  captchaInput: string = '';
  captchaError: string = '';

  constructor(private service: Service, private router: Router) {}

  ngOnInit(): void {
    this.genererCaptcha();
  }

  // Génère une chaîne aléatoire : majuscule, minuscule, chiffre, symbole
  genererCaptcha(): void {
    const majuscules = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sans I/O pour éviter confusion
    const minuscules = 'abcdefghijkmnpqrstuvwxyz';
    const chiffres = '23456789';
    const symboles = '!@#$%&*?';

    // On garantit au moins 1 caractère de chaque type
    let code = '';
    code += majuscules[Math.floor(Math.random() * majuscules.length)];
    code += minuscules[Math.floor(Math.random() * minuscules.length)];
    code += chiffres[Math.floor(Math.random() * chiffres.length)];
    code += symboles[Math.floor(Math.random() * symboles.length)];

    // On complète jusqu'à 8 caractères avec un mélange aléatoire
    const tousLesCaracteres = majuscules + minuscules + chiffres + symboles;
    for (let i = 0; i < 4; i++) {
      code += tousLesCaracteres[Math.floor(Math.random() * tousLesCaracteres.length)];
    }

    // Mélange final (Fisher-Yates)
    this.captchaCode = code
      .split('')
      .sort(() => Math.random() - 0.5)
      .join('');

    this.captchaInput = '';
    this.captchaError = '';
  }

  rafraichirCaptcha(): void {
    this.genererCaptcha();
  }

  onSubmit(): void {
    this.error = null;
    this.captchaError = '';

    if (!this.email) {
      this.error = 'Veuillez entrer votre email.';
      return;
    }

    // 👇 Vérification du captcha (sensible à la casse)
    if (this.captchaInput !== this.captchaCode) {
      this.captchaError = 'Le code saisi ne correspond pas. Réessayez.';
      this.rafraichirCaptcha(); // 👈 on régénère un nouveau code après échec (bonne pratique anti-bruteforce)
      return;
    }

    this.loading = true;
    this.message = null;

    this.service.demanderResetPassword(this.email).subscribe({
      next: (res: { message: string }) => {
        this.loading = false;
        this.message = res.message || 'Un email de réinitialisation a été envoyé.';
      },
      error: (err: any) => {
        this.loading = false;
        this.error = err?.error?.message || 'Une erreur est survenue. Veuillez réessayer.';
        this.rafraichirCaptcha(); // 👈 on régénère aussi en cas d'erreur serveur
      },
    });
  }
}