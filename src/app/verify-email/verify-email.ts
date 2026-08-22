import { Component, OnInit, AfterViewInit, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { Service } from '../service/service';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './verify-email.html',
  styleUrl: './verify-email.css'
})
export class VerifyEmailComponent implements OnInit, AfterViewInit {
  @ViewChild('bgVideo') bgVideo!: ElementRef<HTMLVideoElement>;

  loading = true;
  success = false;
  error = false;
  message = '';
  email = ''; 
  constructor(
    private route: ActivatedRoute,
    public router: Router,
    private authService: Service,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.loading = false;
      this.error = true;
      this.message = 'Token manquant.';
      this.cdr.detectChanges();
      this.redirectToAttente();
      return;
    }

    this.authService.verifierEmail(token).subscribe({
      next: (res) => {
        this.loading = false;
        this.success = true;
        this.message = res.message;
        this.email = res.email || '';   // 👈 assigne AVANT detectChanges
        this.cdr.detectChanges();
      
        const channel = new BroadcastChannel('email-verification');
        channel.postMessage({ type: 'verified' });
        channel.close();
      },
      error: (err) => {
        this.loading = false;
        this.error = true;
        this.message = err.error?.message || 'Token invalide ou expiré.';
        this.cdr.detectChanges();

        // 🔁 Rediriger vers la page d'attente pour permettre de renvoyer l'email
        this.redirectToAttente(err.error?.email);
      }
    });
  }

  ngAfterViewInit(): void {
    // 👇 force le mute + lecture de la vidéo de fond (contourne les restrictions autoplay des navigateurs)
    if (this.bgVideo?.nativeElement) {
      this.bgVideo.nativeElement.muted = true;
      this.bgVideo.nativeElement.play().catch(() => {
        // lecture bloquée par le navigateur, on ignore silencieusement
      });
    }
  }

  private redirectToAttente(email?: string): void {
    // Récupère l'email depuis la réponse backend, sinon depuis le localStorage
    const emailFinal = email || localStorage.getItem('pending_verification_email') || '';

    setTimeout(() => {
      if (emailFinal) {
        this.router.navigate(['/verification-attente'], {
          queryParams: { email: emailFinal }
        });
      } else {
        // Aucun email disponible → retour à l'accueil
        this.router.navigate(['/']);
      }
    }, 2500);
  }
  allerVersAttente(): void {
    const emailFinal = this.email || localStorage.getItem('pending_verification_email') || '';
    if (emailFinal) {
      this.router.navigate(['/verification-attente'], { queryParams: { email: emailFinal } });
    } else {
      this.router.navigate(['/login']); // fallback propre au lieu de home
    }
  }
}