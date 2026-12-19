import { ChangeDetectorRef, Component, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NotificationsPushService } from '../notifications-push.service';

const CLE_MASQUE = 'bandeauAppMasqueJusqua';

/**
 * Petit bandeau (utilisateurs connectés) :
 *  « 📲 Installer l'app » et « 🔔 Activer les notifications ».
 * Peut être masqué pendant 7 jours.
 */
@Component({
  selector: 'app-installation-app',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './installation-app.html',
  styleUrl: './installation-app.css',
})
export class InstallationAppComponent implements OnInit {
  private evenementInstallation: any = null;
  peutInstaller = false;
  activationEnCours = false;
  message = '';
  masque = false;

  constructor(private push: NotificationsPushService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    try {
      const jusqua = Number(localStorage.getItem(CLE_MASQUE) || 0);
      this.masque = jusqua > Date.now();
    } catch {
      /* rien */
    }
    // Les notifications déjà autorisées sont reliées au compte connecté
    setTimeout(() => this.push.resynchroniser(), 5000);
  }

  // Chrome / Edge / Android : on garde l'événement pour proposer l'installation au bon moment
  @HostListener('window:beforeinstallprompt', ['$event'])
  onAvantInstallation(e: Event): void {
    e.preventDefault();
    this.evenementInstallation = e;
    this.peutInstaller = true;
    this.cdr.detectChanges();
  }

  @HostListener('window:appinstalled')
  onInstallee(): void {
    this.peutInstaller = false;
    this.evenementInstallation = null;
    this.message = "✓ Courvoiturage est installée sur votre écran d'accueil";
    this.cdr.detectChanges();
  }

  get connecte(): boolean {
    return !!localStorage.getItem('token');
  }

  get peutActiverNotifications(): boolean {
    return this.push.permission === 'default';
  }

  get visible(): boolean {
    return this.connecte && !this.masque && (this.peutInstaller || this.peutActiverNotifications || !!this.message);
  }

  async installer(): Promise<void> {
    if (!this.evenementInstallation) return;
    this.evenementInstallation.prompt();
    await this.evenementInstallation.userChoice;
    this.evenementInstallation = null;
    this.peutInstaller = false;
    this.cdr.detectChanges();
  }

  async activerNotifications(): Promise<void> {
    this.activationEnCours = true;
    this.message = '';
    try {
      await this.push.activer();
      this.message = '✓ Notifications activées';
      setTimeout(() => {
        this.message = '';
        this.cdr.detectChanges();
      }, 4000);
    } catch {
      this.message =
        Notification.permission === 'denied'
          ? 'Notifications bloquées : autorisez-les dans les réglages du navigateur.'
          : "Impossible d'activer les notifications pour le moment.";
    }
    this.activationEnCours = false;
    this.cdr.detectChanges();
  }

  masquer(): void {
    this.masque = true;
    try {
      localStorage.setItem(CLE_MASQUE, String(Date.now() + 7 * 24 * 3600 * 1000));
    } catch {
      /* rien */
    }
  }
}
