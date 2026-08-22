import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Service } from '../service/service';
import { Router, ActivatedRoute } from '@angular/router';
import { RouterLink } from '@angular/router';
import { DataLogin } from '../data-login';

@Component({
  selector: 'app-forms',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './forms.html',
  styleUrls: ['./forms.css']
})
export class LoginComponent implements OnInit {

  loginForm: FormGroup;
  message = '';
  returnUrl = '/home';

  // Notification de vérification email
  showNotifVerification = false;
  notifType: 'envoye' | 'dejaEnvoye' = 'envoye';
  emailNonVerifie = '';

  // Anti-spam d'envoi : mémorise le dernier email envoyé + quand
  private dernierEmailEnvoye = '';
  private dernierEnvoiTimestamp = 0;
  private readonly DELAI_RENVOI_MS = 2 * 60 * 1000; // 2 minutes

  constructor(
    private fb: FormBuilder,
    private authService: Service,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]]
    });
  }

  ngOnInit(): void {
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/home';
  }

  onSubmit(): void {
    if (this.loginForm.invalid) return;

    this.message = '';
    this.showNotifVerification = false;

    const loginData: DataLogin = {
      email: this.loginForm.value.email,
      motDePasse: this.loginForm.value.password
    };

    this.authService.login(loginData).subscribe({
      next: (response: { accessToken: string; refreshToken: string; email: string; role: string; expiresIn: number; }) => {
        this.authService.saveTokens(response.accessToken, response.refreshToken, response.expiresIn);
        localStorage.setItem('email', response.email);
        localStorage.setItem('role', response.role);
        localStorage.setItem('justLoggedIn', 'true');
        this.router.navigateByUrl(this.returnUrl);
      },
      error: (err: any) => {
        console.error('Erreur de connexion', err);

        if (err.status === 403) {
          this.emailNonVerifie = loginData.email;
          this.gererNotificationVerification(loginData.email);
        } else if (err.status === 401) {
          this.message = err.error?.message ?? 'Email ou mot de passe incorrect.';
        } else {
          this.message = 'Une erreur est survenue. Veuillez réessayer.';
        }

        this.cdr.detectChanges();
      }
    });
  }

  private gererNotificationVerification(email: string): void {
    const maintenant = Date.now();
    const envoiRecent =
      this.dernierEmailEnvoye === email &&
      (maintenant - this.dernierEnvoiTimestamp) < this.DELAI_RENVOI_MS;

    if (envoiRecent) {
      // 🆕 déjà envoyé récemment -> pas de nouvel appel backend, juste la notif
      this.notifType = 'dejaEnvoye';
      this.showNotifVerification = true;
      this.cdr.detectChanges();
      return;
    }

    this.authService.renvoyerVerification(email).subscribe({
      next: () => {
        this.dernierEmailEnvoye = email;
        this.dernierEnvoiTimestamp = Date.now();
        this.notifType = 'envoye';
        this.showNotifVerification = true;
        this.cdr.detectChanges();
      },
      error: () => {
        // même en cas d'erreur backend (ex: déjà envoyé côté serveur), on affiche "déjà envoyé"
        this.notifType = 'dejaEnvoye';
        this.showNotifVerification = true;
        this.cdr.detectChanges();
      }
    });
  }

  fermerNotif(): void {
    this.showNotifVerification = false;
  }
}