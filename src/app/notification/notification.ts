import { Component, OnInit, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Service } from '../service/service';
import { forkJoin, of } from 'rxjs';

@Component({
  selector: 'app-notification',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './notification.html',
  styleUrl: './notification.css',
})
export class NotificationComponent implements OnInit {
  showViderDropdown = false;
  notifications: any[] = [];
  loading = true;
  error = false;
  filtre: 'toutes' | 'non-lues' = 'toutes';
  utilisateur: any = null;

  showAvisModal = false;
  notifAvisSelectionnee: any = null;
  noteSelectionnee = 0;
  commentaire = '';
  avisEnvoi = false;
  avisEnvoye = false;
  avisError: string | null = null;
  etoiles = [1, 2, 3, 4, 5];

  // Mode sélection (suppression multiple)
  modeSelection = false;
  selectionnees: Set<number> = new Set();
  suppressionEnCours = false;

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.chargerNotifications();
  }

  chargerNotifications(): void {
    this.loading = true;
    const email = localStorage.getItem('email');
    if (!email) {
      this.loading = false;
      return;
    }

    this.service.user_dataill(email).subscribe({
      next: (user: any) => {
        this.utilisateur = user;
        this.service.getAllNotifications(user.id).subscribe({
          next: (data: any[]) => {
            this.notifications = data.sort((a: any, b: any) =>
              new Date(b.dateCreation).getTime() - new Date(a.dateCreation).getTime()
            );
            this.loading = false;
            this.cdr.detectChanges();
          },
          error: () => {
            this.error = true;
            this.loading = false;
            this.cdr.detectChanges();
          }
        });
      },
      error: () => {
        this.error = true;
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  get notificationsFiltrees(): any[] {
    if (this.filtre === 'non-lues') {
      return this.notifications.filter(n => !n.lu);
    }
    return this.notifications;
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.showViderDropdown) {
      this.showViderDropdown = false;
      this.cdr.detectChanges();
    }
  }

  clickNotification(notif: any): void {
    if (this.modeSelection) {
      this.toggleSelection(notif.id);
      return;
    }

    if (notif.type === 'RESERVATION_DEMANDE') {
      return;
    }

    this.marquerLue(notif);

    if (notif.type === 'AVIS_A_DONNER' || notif.type === 'DEMANDE_AVIS') {
      this.ouvrirModalAvis(notif);
      return;
    }

    // 🚗 Un toucher ouvre directement le trajet (alerte, rappel, modification…)
    if (notif.trajetId && this.ouvreLeTrajet(notif.type)) {
      this.ouvrirTrajet(notif);
    }
  }

  ouvreLeTrajet(type: string): boolean {
    return ['ALERTE_TRAJET', 'RAPPEL_DEPART', 'TRAJET_AUJOURD_HUI', 'TRAJET_MODIFIE', 'RESERVATION_CONFIRMEE'].includes(type);
  }

  ouvrirTrajet(notif: any, event?: Event): void {
    event?.stopPropagation();
    if (!notif?.trajetId) return;
    this.marquerLue(notif);
    this.service.showTrajetDetail(notif.trajetId);
  }

  ouvrirModalAvis(notif: any): void {
    this.notifAvisSelectionnee = notif;
    this.noteSelectionnee = 0;
    this.commentaire = '';
    this.avisEnvoye = false;
    this.avisError = null;
    this.showAvisModal = true;
  }

  fermerModalAvis(): void {
    this.showAvisModal = false;
    this.notifAvisSelectionnee = null;
  }

  setNote(note: number): void {
    this.noteSelectionnee = note;
  }

  soumettreAvis(): void {
    if (this.noteSelectionnee === 0) {
      this.avisError = 'Veuillez sélectionner une note.';
      return;
    }

    if (!this.utilisateur?.id || !this.notifAvisSelectionnee) return;

    this.avisEnvoi = true;
    this.avisError = null;

    this.service.creerAvis({
      auteurId: this.utilisateur.id,
      destinataireId: this.notifAvisSelectionnee.conducteurId
                   ?? this.notifAvisSelectionnee.trajet?.conducteur?.id,
      trajetId: this.notifAvisSelectionnee.trajetId
              ?? this.notifAvisSelectionnee.trajet?.id,
      note: this.noteSelectionnee,
      commentaire: this.commentaire
    }).subscribe({
      next: () => {
        this.avisEnvoi = false;
        this.avisEnvoye = true;
        this.marquerLue(this.notifAvisSelectionnee);
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.avisEnvoi = false;
        this.avisError = err.error?.message || 'Erreur lors de l\'envoi de l\'avis.';
        this.cdr.detectChanges();
      }
    });
  }

  marquerLue(notif: any): void {
    if (notif.lu) return;
    this.service.marquerNotifLue(notif.id).subscribe({
      next: () => {
        notif.lu = true;
        this.cdr.detectChanges();
      }
    });
  }

  marquerToutesLues(): void {
    this.notifications.filter(n => !n.lu).forEach(n => this.marquerLue(n));
  }

  tempsRelatif(dateStr: string): string {
    const now = new Date();
    const date = new Date(dateStr);
    const diff = Math.floor((now.getTime() - date.getTime()) / 1000);
    if (diff < 60) return 'À l\'instant';
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
    return `${Math.floor(diff / 86400)}j`;
  }

  getIcon(notif: any): string {
    if (notif.statutAffiche === 'CONFIRMEE') return '✅';
    if (notif.statutAffiche === 'REFUSEE') return '🚫';

    switch (notif.type) {
      case 'ALERTE_TRAJET': return '🔔';
      case 'RAPPEL_DEPART': return '⏰';
      case 'RESERVATION_ANNULEE': return '↩️';
      case 'PARRAINAGE': return '🎁';
      case 'SIGNALEMENT': return '🚩';
      case 'RESERVATION_CONFIRMEE': return '🪑';
      case 'TRAJET_MODIFIE': return '✏️';
      case 'TRAJET_ANNULE': return '❌';
      case 'TRAJET_AUJOURD_HUI': return '📅';
      case 'AVIS_A_DONNER': return '⭐';
      case 'DEMANDE_AVIS': return '⭐';
      case 'NOUVEAU_MESSAGE': return '💬';
      case 'PROFIL_VERIFIE': return '🛡️';
      case 'PAIEMENT_REMBOURSE': return '💳';
      case 'NOUVEL_AMI': return '👤';
      case 'TRAJET_DISPONIBLE': return '🚗';
      default: return '🔔';
    }
  }

  getTitre(notif: any): string {
    if (notif.statutAffiche === 'CONFIRMEE') return 'Réservation confirmée';
    if (notif.statutAffiche === 'REFUSEE') return 'Réservation refusée';

    switch (notif.type) {
      case 'ALERTE_TRAJET': return 'Nouveau trajet pour vous';
      case 'RAPPEL_DEPART': return 'Départ bientôt';
      case 'RESERVATION_ANNULEE': return 'Réservation annulée';
      case 'PARRAINAGE': return 'Parrainage';
      case 'SIGNALEMENT': return 'Signalement';
      case 'RESERVATION_CONFIRMEE': return 'Réservation confirmée';
      case 'TRAJET_MODIFIE': return 'Trajet modifié';
      case 'TRAJET_ANNULE': return 'Trajet annulé';
      case 'TRAJET_AUJOURD_HUI': return 'Rappel trajet';
      case 'AVIS_A_DONNER': return 'Avis à donner';
      case 'DEMANDE_AVIS': return 'Avis à donner';
      case 'NOUVEAU_MESSAGE': return 'Nouveau message';
      case 'PROFIL_VERIFIE': return 'Vérification de profil';
      case 'PAIEMENT_REMBOURSE': return 'Paiement remboursé';
      case 'NOUVEL_AMI': return 'Nouvel ami';
      case 'TRAJET_DISPONIBLE': return 'Nouveau trajet disponible';
      default: return 'Notification';
    }
  }

  getColor(notif: any): string {
    if (notif.statutAffiche === 'CONFIRMEE') return '#1D9E75';
    if (notif.statutAffiche === 'REFUSEE') return '#A32D2D';

    switch (notif.type) {
      case 'ALERTE_TRAJET': return '#34d399';
      case 'RAPPEL_DEPART': return '#f59e0b';
      case 'RESERVATION_ANNULEE': return '#A32D2D';
      case 'PARRAINAGE': return '#a855f7';
      case 'SIGNALEMENT': return '#ef4444';
      case 'RESERVATION_CONFIRMEE': return '#185FA5';
      case 'TRAJET_MODIFIE': return '#BA7517';
      case 'TRAJET_ANNULE': return '#A32D2D';
      case 'TRAJET_AUJOURD_HUI': return '#1D9E75';
      case 'AVIS_A_DONNER': return '#BA7517';
      case 'DEMANDE_AVIS': return '#BA7517';
      case 'NOUVEAU_MESSAGE': return '#185FA5';
      case 'PROFIL_VERIFIE': return '#1D9E75';
      case 'PAIEMENT_REMBOURSE': return '#185FA5';
      case 'NOUVEL_AMI': return '#1D9E75';
      case 'TRAJET_DISPONIBLE': return '#34d399';
      default: return '#185FA5';
    }
  }

  /** Petit tag catégorie affiché en bas de carte / en haut au survol */
  getTag(notif: any): string {
    if (notif.statutAffiche === 'CONFIRMEE' || notif.statutAffiche === 'REFUSEE') return 'RÉSERVATION';

    switch (notif.type) {
      case 'RESERVATION_CONFIRMEE':
      case 'RESERVATION_DEMANDE':
        return 'RÉSERVATION';
      case 'TRAJET_MODIFIE':
      case 'TRAJET_AUJOURD_HUI':
      case 'TRAJET_DISPONIBLE':
        return 'TRAJET';
      case 'TRAJET_ANNULE':
        return 'ANNULATION';
      case 'AVIS_A_DONNER':
      case 'DEMANDE_AVIS':
        return 'ÉVALUATION';
      case 'NOUVEAU_MESSAGE':
        return 'MESSAGE';
      case 'PROFIL_VERIFIE':
        return 'SÉCURITÉ';
      case 'PAIEMENT_REMBOURSE':
        return 'PAIEMENT';
      case 'NOUVEL_AMI':
        return 'AMI';
      default:
        return 'INFO';
    }
  }

  /** Bouton d'action principal affiché au survol (selon le type de notif) */
  getActionLabel(notif: any): string | null {
    switch (notif.type) {
      case 'TRAJET_ANNULE': return 'Chercher un autre trajet';
      case 'RESERVATION_CONFIRMEE':
      case 'TRAJET_MODIFIE':
      case 'TRAJET_AUJOURD_HUI':
      case 'TRAJET_DISPONIBLE':
        return 'Voir le trajet';
      case 'PROFIL_VERIFIE': return 'Voir mon profil';
      case 'NOUVEAU_MESSAGE': return 'Répondre';
      case 'NOUVEL_AMI': return 'Voir le profil';
      default: return null;
    }
  }

  /** Exécute l'action principale du bouton contextuel */
  executerAction(notif: any, event: Event): void {
    event.stopPropagation();

    switch (notif.type) {
      case 'TRAJET_ANNULE':
        this.service.showSearch();
        break;
      case 'RESERVATION_CONFIRMEE':
      case 'TRAJET_MODIFIE':
      case 'TRAJET_AUJOURD_HUI':
      case 'TRAJET_DISPONIBLE': {
        const trajetId = notif.trajetId ?? notif.trajet?.id;
        if (trajetId) this.service.showTrajetDetail(trajetId);
        break;
      }
      case 'PROFIL_VERIFIE':
        this.service.showProfile();
        break;
      case 'NOUVEAU_MESSAGE':
        this.service.setActiveView('messanger');
        break;
      case 'NOUVEL_AMI':
        this.service.setActiveView('frends');
        break;
    }
  }

  get nonLuesCount(): number {
    return this.notifications.filter(n => !n.lu).length;
  }

  confirmerReservation(notif: any): void {
    if (!notif.reservationId) return;

    this.service.confirmerReservation(notif.reservationId).subscribe({
      next: () => {
        this.notifications = this.notifications.filter(n => n.id !== notif.id);
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('❌ Erreur confirmation:', err)
    });
  }

  refuserReservation(notif: any): void {
    if (!notif.reservationId) return;

    this.service.refuserReservation(notif.reservationId).subscribe({
      next: () => {
        this.notifications = this.notifications.filter(n => n.id !== notif.id);
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('❌ Erreur refus:', err)
    });
  }

  /** Suppression d'une seule notification (bouton "Supprimer" en mode survol) */
  supprimerUne(id: number, event: Event): void {
    event.stopPropagation();
    this.service.supprimerNotification(id).subscribe({
      next: () => {
        this.notifications = this.notifications.filter(n => n.id !== id);
        this.selectionnees.delete(id);
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('❌ Erreur suppression:', err)
    });
  }

  // ══════════════════════════════════════════
  // MODE SÉLECTION / SUPPRESSION MULTIPLE
  // ══════════════════════════════════════════

  activerModeSelection(): void {
    this.modeSelection = true;
    this.selectionnees.clear();
  }

  annulerSelection(): void {
    this.modeSelection = false;
    this.selectionnees.clear();
  }

  toggleSelection(id: number, event?: Event): void {
    event?.stopPropagation();
    if (this.selectionnees.has(id)) {
      this.selectionnees.delete(id);
    } else {
      this.selectionnees.add(id);
    }
  }

  estSelectionnee(id: number): boolean {
    return this.selectionnees.has(id);
  }

  get toutesSelectionnees(): boolean {
    return this.notificationsFiltrees.length > 0
      && this.notificationsFiltrees.every(n => this.selectionnees.has(n.id));
  }

  toggleToutSelectionner(): void {
    if (this.toutesSelectionnees) {
      this.notificationsFiltrees.forEach(n => this.selectionnees.delete(n.id));
    } else {
      this.notificationsFiltrees.forEach(n => this.selectionnees.add(n.id));
    }
  }

  supprimerSelection(): void {
    if (this.selectionnees.size === 0 || this.suppressionEnCours) return;

    const ids = Array.from(this.selectionnees);
    this.suppressionEnCours = true;

    const appels = ids.map(id => this.service.supprimerNotification(id));

    forkJoin(appels).subscribe({
      next: () => {
        this.notifications = this.notifications.filter(n => !this.selectionnees.has(n.id));
        this.selectionnees.clear();
        this.modeSelection = false;
        this.suppressionEnCours = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('❌ Erreur suppression sélection:', err);
        this.suppressionEnCours = false;
        this.cdr.detectChanges();
      }
    });
  }

  viderTout(): void {
    if (this.notificationsFiltrees.length === 0 || this.suppressionEnCours) return;

    const confirmation = confirm(
      `Supprimer toutes les notifications ${this.filtre === 'non-lues' ? 'non lues' : ''} (${this.notificationsFiltrees.length}) ?`
    );
    if (!confirmation) return;

    const idsAvider = this.notificationsFiltrees.map(n => n.id);
    this.suppressionEnCours = true;

    const appels = idsAvider.map(id => this.service.supprimerNotification(id));

    forkJoin(appels.length > 0 ? appels : [of(null)]).subscribe({
      next: () => {
        this.notifications = this.notifications.filter(n => !idsAvider.includes(n.id));
        this.suppressionEnCours = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('❌ Erreur vidage notifications:', err);
        this.suppressionEnCours = false;
        this.cdr.detectChanges();
      }
    });
  }

  toggleViderDropdown(event: Event): void {
    event.stopPropagation();
    this.showViderDropdown = !this.showViderDropdown;
  }

  fermerViderDropdown(): void {
    this.showViderDropdown = false;
  }
  /** Bloque le conducteur associé à la notification (bouton "🚫 Bloquer" au survol) */
bloquerUtilisateur(notif: any, event: Event): void {
  event.stopPropagation();

  const utilisateurBloqueId = notif.conducteurId;
  if (!utilisateurBloqueId || !this.utilisateur?.id) return;

  const confirmation = confirm(
    'Bloquer cet utilisateur ? Vous ne recevrez plus de notifications le concernant.'
  );
  if (!confirmation) return;

  this.service.bloquerUtilisateur(this.utilisateur.id, utilisateurBloqueId).subscribe({
    next: () => {
      // on retire d'un coup toutes les notifs déjà reçues de ce conducteur
      this.notifications = this.notifications.filter(n => n.conducteurId !== utilisateurBloqueId);
      this.cdr.detectChanges();
    },
    error: (err: any) => console.error('❌ Erreur blocage utilisateur:', err)
  });
}
}