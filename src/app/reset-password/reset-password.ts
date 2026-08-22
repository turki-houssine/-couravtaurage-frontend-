import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Service } from '../service/service';// 👈 ajuste ce chemin selon l'emplacement réel de service.ts

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './reset-password.html',
  styleUrl: './reset-password.css',
})
export class ResetPassword implements OnInit {
  token: string = '';
  nouveauMotDePasse: string = '';
  confirmationMotDePasse: string = '';
  loading: boolean = false;
  message: string | null = null;
  error: string | null = null;
  tokenMissing: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private service: Service
  ) {}

  ngOnInit(): void {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    if (!this.token) {
      this.tokenMissing = true;
      this.error = 'Lien invalide : le token est manquant.';
    }
  }

  onSubmit(): void {
    this.error = null;
    this.message = null;

    if (!this.nouveauMotDePasse || !this.confirmationMotDePasse) {
      this.error = 'Veuillez remplir les deux champs.';
      return;
    }

    if (this.nouveauMotDePasse !== this.confirmationMotDePasse) {
      this.error = 'Les mots de passe ne correspondent pas.';
      return;
    }

    if (this.nouveauMotDePasse.length < 6) {
      this.error = 'Le mot de passe doit contenir au moins 6 caractères.';
      return;
    }

    this.loading = true;

    this.service.reinitialiserMotDePasse(this.token, this.nouveauMotDePasse).subscribe({
      next: (res: { message: string }) => {
        this.loading = false;
        this.message = res.message || 'Mot de passe réinitialisé avec succès.';
        setTimeout(() => this.router.navigate(['/login']), 2000);
      },
      error: (err: any) => {
        this.loading = false;
        this.error = err?.error?.message || 'Une erreur est survenue. Veuillez réessayer.';
      },
    });
  }
}