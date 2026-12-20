import { inject, Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { LangueService } from '../langue/langue.service';
import { TraduirePipe } from '../langue/traduire.pipe';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { Service } from '../service/service';
import { Utilisateur } from '../utilisateur';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule, TraduirePipe],
  templateUrl: './navbar.html',
  styleUrls: ['./navbar.css']
})
export class NavbarComponent implements OnInit {
  // 🌍 Langue de l'interface
  langue = inject(LangueService);


  utilisateur: Utilisateur | null = null;
  sidebarOpen = false;
  mobileMenuOpen = false;
  role: string | null = null;
  estConnecte: boolean = false; // 👈 AJOUTÉ

  constructor(
    private userService: Service,
    private cdr: ChangeDetectorRef,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.userService.sidebarOpen$.subscribe({
      next: (isOpen: boolean) => {
        this.sidebarOpen = isOpen;
        this.cdr.detectChanges();
      },
      error: (err) => console.error(err)
    });

    this.role = localStorage.getItem('role');

    const email = localStorage.getItem('email');
    const token = localStorage.getItem('token');

    // 👇 AJOUTÉ — considéré connecté seulement si email ET token sont présents
    this.estConnecte = !!email && !!token;

    if (email && token) {
      this.userService.user_dataill(email).subscribe({
        next: (user: Utilisateur) => {
          this.utilisateur = user;
          if (user && (user as any).role) {
            this.role = (user as any).role;
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          console.error('❌ Erreur:', err);
          // 👇 AJOUTÉ — si la récupération échoue (ex: token invalide), on retombe en "non connecté"
          this.estConnecte = false;
          this.cdr.detectChanges();
        }
      });
    }
  }

  openSidebar(): void {
    this.userService.openSidebar();
  }

  close() {
    this.userService.closeSidebar();
    this.mobileMenuOpen = false;
  }

  logout() {
    localStorage.removeItem('email');
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    window.location.href = '/login';
  }

  goToProfile(): void { this.userService.showProfile(); this.close(); }
  goToTrips(): void { this.userService.showTrips(); this.close(); }
  goToDiscover(): void { this.userService.showSearch(); this.close(); }
  goToNotifications(): void { this.userService.showNotifications(); this.close(); }
  goToMessanger(): void { this.userService.setActiveView('messanger'); this.close(); }
  goToFrends(): void { this.userService.setActiveView('frends'); this.close(); }
  goToAdmin(): void {
    this.userService.setActiveView('admin');
    this.close();
  }
  getPhotoUrl(photoUrl: string | null | undefined): string {
    return this.userService.getPhotoUrl(photoUrl);
  }

  onImageError(event: Event): void {
    const img = event.target as HTMLImageElement;
    if (img.src.includes('user.png')) {
      img.onerror = null;
      return;
    }
    img.src = 'user.png';
  }

  goToReservations(): void {
    this.userService.showReservations();
    this.close();
  }
  goToPanier(): void {
    this.userService.showPanier();
    this.close();
  }
  goToHome(): void {
    this.userService.showAccueil();
    this.close();
  }
  goToCarte(): void {
    this.userService.showCarteInteractive();
    this.close();
  }

  // 👇 AJOUTÉ — redirige un visiteur non connecté vers le login
  goToLogin(): void {
    this.router.navigate(['/login']);
    this.close();
  }
  goToAssistant(): void {
    this.userService.showAssistant();
    this.close();
  }
  goToStatistiques(): void { this.userService.showStatistiques(); this.close(); }
  
}