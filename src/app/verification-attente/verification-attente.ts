import { Component, OnInit, OnDestroy, AfterViewInit, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Service } from '../service/service';

@Component({
  selector: 'app-verification-attente',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './verification-attente.html',
  styleUrls: ['./verification-attente.css']
})
export class VerificationAttenteComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('bgVideo') bgVideo!: ElementRef<HTMLVideoElement>;

  email = '';
  progression = 66; // Inscription faite + email envoyé = 2/3 étapes

  envoiEnCours = false;
  emailRenvoye = false;
  emailVerifie = false;

  private channel!: BroadcastChannel;
  private pollingInterval: any; // 👈 timer du polling

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private authService: Service,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.email = this.route.snapshot.queryParamMap.get('email')
      || localStorage.getItem('pending_verification_email')
      || '';

    if (!this.email) {
      // Pas d'email fourni -> retour à l'accueil, page non accessible directement
      this.router.navigate(['/']);
      return;
    }

    // 👇 écoute l'onglet où l'utilisateur clique le lien reçu par mail (cas même navigateur)
    this.channel = new BroadcastChannel('email-verification');
    this.channel.onmessage = (event) => {
      if (event.data?.type === 'verified') {
        this.marquerCommeVerifie();
      }
    };

    // 👇 polling backend — couvre le cas où le lien est ouvert dans un autre onglet/navigateur/appareil
    this.demarrerPolling();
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

  private demarrerPolling(): void {
    this.pollingInterval = setInterval(() => {
      this.authService.verifierStatutEmail(this.email).subscribe({
        next: (res) => {
          if (res.estVerifie && !this.emailVerifie) {
            this.marquerCommeVerifie();
          }
        },
        error: () => {
          // on ignore l'erreur ponctuelle, on retente au prochain tick
        }
      });
    }, 3000);
  }

  private marquerCommeVerifie(): void {
    this.emailVerifie = true;
    this.progression = 100;
    this.cdr.detectChanges();

    clearInterval(this.pollingInterval);

    // Nettoyage : plus besoin de retenir l'email en attente
    localStorage.removeItem('pending_verification_email');

    setTimeout(() => this.router.navigate(['/login']), 2000);
  }

  ngOnDestroy(): void {
    this.channel?.close();
    clearInterval(this.pollingInterval); // 👈 évite que le polling continue après avoir quitté la page
  }

  renvoyerEmail(): void {
    if (!this.email || this.envoiEnCours) return;

    this.envoiEnCours = true;
    this.emailRenvoye = false;
    this.cdr.detectChanges();

    this.authService.renvoyerVerification(this.email).subscribe({
      next: () => {
        this.envoiEnCours = false;
        this.emailRenvoye = true;
        this.cdr.detectChanges();

        // Remet le bouton dans son état normal après 4s
        setTimeout(() => {
          this.emailRenvoye = false;
          this.cdr.detectChanges();
        }, 4000);
      },
      error: () => {
        this.envoiEnCours = false;
        this.emailRenvoye = true; // on affiche quand même "envoyé" même si déjà envoyé côté backend
        this.cdr.detectChanges();

        setTimeout(() => {
          this.emailRenvoye = false;
          this.cdr.detectChanges();
        }, 4000);
      }
    });
  }
}