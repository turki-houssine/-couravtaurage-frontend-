import { Component, OnInit, OnDestroy, ChangeDetectorRef, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Newtrajet } from '../newtrajet/newtrajet';
import { CarteInteractiveComponent } from '../carte-interactive/carte-interactive';

import { RouterModule, ActivatedRoute } from '@angular/router';
import { TraduirePipe } from '../langue/traduire.pipe';
import { DemandesPassagersComponent } from '../demandes-passagers/demandes-passagers';
import { Service, VueActive } from '../service/service';
import { NavbarComponent } from '../navbar/navbar';
import { TrajetRecherche } from '../trajet-recherche/trajet-recherche';
import { TrajetDetaill } from '../trajet-detaill/trajet-detaill';
import { Mytrajet } from '../mytrajet/mytrajet';
import { Myprofile } from '../myprofile/myprofile';
import { DemandeAmi } from '../demande-ami';
import { NotificationApp } from '../notification-app';
import { NotificationComponent } from '../notification/notification';
import { Messanger } from '../messanger/messanger';
import { Frends } from '../frends/frends';
import { AdminComponent } from '../admin-users-component/admin-users-component';
import { Utilisateur } from '../utilisateur';
import{MesReservations}from '../mes-reservations/mes-reservations';
import{Panier}from'../panier/panier';
import { Paiement } from '../paiement/paiement';
import{Accueil}from '../accueil/accueil';
import { Footer } from '../footer/footer';
import { Contact } from '../contact/contact';
import { CookiesComponent } from '../cookies/cookies';
import { CguComponent } from '../cgu/cgu';
import { DonneesComponent } from '../donnees/donnees';
import { AssistantComponent } from '../assistant/assistant';
import { PremiumComponent } from '../premium/premium';
import { StatistiquesComponent } from '../statistiques/statistiques';
@Component({
  selector: 'app-home-detaill',
  
  imports: [
    TraduirePipe,
    DemandesPassagersComponent,
    CommonModule,
    RouterModule,
    FormsModule,
    NavbarComponent,
    TrajetRecherche,
    TrajetDetaill,
    Mytrajet,
    Myprofile,
    NotificationComponent,
    Messanger,
    Frends,  Paiement, PremiumComponent,
    AdminComponent,Newtrajet,MesReservations,Panier,Accueil,CarteInteractiveComponent,Footer,Contact,CguComponent,DonneesComponent,CookiesComponent,AssistantComponent 
  ,StatistiquesComponent],
  standalone: true, 
  templateUrl: './home-detaill.html',
  styleUrls: ['./home-detaill.css']
})
export class HomeDetaill implements OnInit, OnDestroy {
  estVisiteur: boolean = false;
  afficherNouveauTrajet: boolean = false;
  notifsTrajets: NotificationApp[] = [];
  notifsTrajetVisible = false;
  private notifsInterval: any = null;
  trajet: any = null;
  conducteur: any = null;
  vehicule: any = null;
  utilisateur: Utilisateur | null = null;
  mesTrajets: any[] = [];
  private bienvenueDejaTraitee: boolean = false;

  // 👇 AJOUTÉ — état du message de bienvenue
  afficherBienvenue: boolean = false;
  private timerBienvenue: any = null;

  loading: boolean = true;
  error: boolean = false;
  selectedPlaces: number = 1;
  submitting: boolean = false;
  reservationSuccess: boolean = false;
  reservationError: boolean = false;

  
  selectedTrajetId: number | null = null;
  demandesNotif: DemandeAmi[] = [];
  notifVisible: boolean = false;
  private notifInterval: any = null;
  private demandesDejaVues: Set<number> = new Set();

  // 👇 empêche l'initialisation multiple des écouteurs/intervals
  private ecouteursInitialises: boolean = false;
  activeView: VueActive = 'accueil'; 
  // 👇 AJOUTÉ — état + données pour le hero de la home
  rechercheDepart: string = '';
  rechercheArrivee: string = '';
  afficherVisiteurPopup: boolean = false;

  // 👇 AJOUTÉ: coupe le son dès que la vidéo apparaît
  @ViewChild('visiteurVideo') set visiteurVideo(el: ElementRef<HTMLVideoElement> | undefined) {
    if (el) {
      el.nativeElement.muted = true;
      el.nativeElement.volume = 0;
    }
  }
  constructor(
    private travelService: Service,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    // 🔗 Lien partagé ou notification : /home?trajet=123 ouvre directement le trajet
    this.route.queryParamMap.subscribe((params) => {
      const id = Number(params.get('trajet'));
      if (id > 0) {
        setTimeout(() => this.travelService.showTrajetDetail(id), 0);
      }
    });

    // 👇 UNIQUE souscription à activeView$
    this.travelService.activeView$.subscribe({
      next: (view: VueActive) => {
        this.activeView = view;

        if (view === 'trips' && this.utilisateur?.id) {
          this.chargerMesTrajets();
        }

        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => console.error('Erreur changement de vue :', err)
    });

    this.travelService.selectedTrajetId$.subscribe({
      next: (id: number | null) => {
        this.selectedTrajetId = id;
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => console.error('Erreur trajet sélectionné :', err)
    });

    const email = localStorage.getItem('email');
    if (email) {
      this.travelService.user_dataill(email).subscribe({
        next: (userData: Utilisateur) => {
          this.utilisateur = userData;
          this.estVisiteur = false;            // 👈 AJOUTÉ
          this.afficherVisiteurPopup = false;  // 👈 AJOUTÉ
          this.travelService.setUtilisateurConnecte(userData);

          if (!this.ecouteursInitialises) {
            this.demarrerVerificationNotifs();
            this.demarrerVerificationNotifsTrajets();
            this.ecouteursInitialises = true;
          }

          if (this.activeView === 'trips') {
            this.chargerMesTrajets();
          }

          // vérifie si l'utilisateur vient de se connecter
          this.verifierBienvenue();

          this.cdr.detectChanges();
        },
        error: (err: HttpErrorResponse) => {
          console.error('Erreur initialisation utilisateur :', err);
          this.loading = false;
          this.ouvrirPopupVisiteur(); // 👈 AJOUTÉ
          this.cdr.detectChanges();
        }
      });
    } else {
      this.loading = false;
      this.ouvrirPopupVisiteur(); // 👈 AJOUTÉ
    }

    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.chargerDonniesTrajet(Number(id));
      this.travelService.showTrajetDetail(Number(id));
    } else {
      this.loading = false;
    }

    this.chargerProchainsTrajets();
  }

  // 📱 Barre d'onglets du téléphone
  allerAccueil(): void {
    this.travelService.showAccueil();
    window.scrollTo({ top: 0 });
  }

  allerMessages(): void {
    this.travelService.setActiveView('messanger');
    window.scrollTo({ top: 0 });
  }

  allerProfil(): void {
    this.travelService.showProfile();
    window.scrollTo({ top: 0 });
  }

  publierTrajet(): void {
    this.travelService.showTrips();
    this.afficherNouveauTrajet = true;
    window.scrollTo({ top: 0 });
    this.cdr.detectChanges();
  }

  // 👇 AJOUTÉ — vérifie et déclenche le message de bienvenue une seule fois
  private verifierBienvenue(): void {
    if (this.bienvenueDejaTraitee) return;
    this.bienvenueDejaTraitee = true;

    const justLoggedIn = localStorage.getItem('justLoggedIn');
    if (justLoggedIn === 'true') {
      localStorage.removeItem('justLoggedIn');

      this.afficherBienvenue = true;

      this.timerBienvenue = setTimeout(() => {
        this.afficherBienvenue = false;
        this.cdr.detectChanges();
      },  10000);
    }
  }

  // 👇 AJOUTÉ — ferme le message manuellement
  fermerBienvenue(): void {
    this.afficherBienvenue = false;
    if (this.timerBienvenue) clearTimeout(this.timerBienvenue);
  }

  // 👇 AJOUTÉ — lance la recherche depuis le champ du hero
  rechercher(): void {
    if (!this.rechercheDepart.trim() || !this.rechercheArrivee.trim()) return;
    this.travelService.showSearch();
    // NOTE : TrajetRecherche a ses propres champs de saisie ; pour pré-remplir
    // automatiquement ces champs avec rechercheDepart/rechercheArrivee, il faut
    // un BehaviorSubject partagé dans Service (voir message précédent).
  }

  // 👇 AJOUTÉ — bouton "Tout voir" de la section Prochains trajets
  voirTousTrajets(): void {
    this.travelService.showSearch();
  }
    // 👇 AJOUTÉ — ouvre la fenêtre visiteur (sauf si le visiteur l'a déjà fermée)
    private ouvrirPopupVisiteur(): void {
      this.estVisiteur = true;
      if (sessionStorage.getItem('visiteurPopupFerme') !== 'true') {
        this.afficherVisiteurPopup = true;
      }
    }
  
    // 👇 AJOUTÉ — ferme la fenêtre visiteur
    fermerVisiteurPopup(): void {
      this.afficherVisiteurPopup = false;
      sessionStorage.setItem('visiteurPopupFerme', 'true');
    }

  // 👇 AJOUTÉ — clic sur "Voir détails" d'une carte trajet
 

  demarrerVerificationNotifsTrajets(): void {
    if (this.notifsInterval) {
      clearInterval(this.notifsInterval);
    }
    this.verifierNotifsTrajets();
    this.notifsInterval = setInterval(() => {
      this.verifierNotifsTrajets();
    }, 60000);
  }

  chargerMesTrajets(): void {
    if (!this.utilisateur?.id) return;
    this.mesTrajets = [];

    this.travelService.getTrajetsByConducteur(this.utilisateur.id).subscribe({
      next: (data: any[]) => {
        this.mesTrajets = data ?? [];
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur trajets - status:', err.status);
        console.error('Erreur trajets - message:', err.message);
        console.error('Erreur trajets - body:', err.error);
        this.mesTrajets = [];
        this.cdr.detectChanges();
      }
    });
  }

  chargerDonniesTrajet(id: number): void {
    this.loading = true;
    this.error = false;

    this.travelService.getTrajetById(id).subscribe({
      next: (trajetData: any) => {
        this.trajet = trajetData;
        this.loading = false;

        if (this.trajet.conducteurId) {
          this.travelService.getUserById(this.trajet.conducteurId).subscribe({
            next: (userData: Utilisateur) => {
              this.conducteur = userData;
              this.cdr.detectChanges();
            },
            error: (err: HttpErrorResponse) => console.error('Erreur conducteur:', err)
          });
        }
        if (this.trajet.vehiculeId) {
          this.travelService.getVehiculeById(this.trajet.vehiculeId).subscribe({
            next: (vehiculeData: any) => {
              this.vehicule = vehiculeData;
              this.cdr.detectChanges();
            },
            error: (err: HttpErrorResponse) => console.error('Erreur véhicule:', err)
          });
        }
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur trajet:', err);
        this.loading = false;
        this.error = true;
        this.cdr.detectChanges();
      }
    });
  }

  openSidebar(): void { this.travelService.openSidebar(); }
  showSearch(): void { this.travelService.showSearch(); }

  incrementPlaces(): void {
    if (this.trajet && this.selectedPlaces < this.trajet.placesDisponibles) {
      this.selectedPlaces++;
      this.cdr.detectChanges();
    }
  }

  decrementPlaces(): void {
    if (this.selectedPlaces > 1) {
      this.selectedPlaces--;
      this.cdr.detectChanges();
    }
  }

  reserver(): void {
    if (!this.utilisateur || !this.utilisateur.id) {
      this.reservationError = true;
      return;
    }

    this.submitting = true;
    this.reservationSuccess = false;
    this.reservationError = false;

    const reservationPayload = {
      passagerId: this.utilisateur.id,
      trajetId: this.trajet.id,
      nombrePlaces: this.selectedPlaces
    };

    this.travelService.createReservation(reservationPayload).subscribe({
      next: () => {
        this.submitting = false;
        this.reservationSuccess = true;
        this.trajet.placesDisponibles -= this.selectedPlaces;
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur réservation :', err);
        this.submitting = false;
        this.reservationError = true;
        this.cdr.detectChanges();
      }
    });
  }

  demarrerVerificationNotifs(): void {
    if (this.notifInterval) {
      clearInterval(this.notifInterval);
    }
    this.verifierDemandesAmis();
    this.notifInterval = setInterval(() => {
      this.verifierDemandesAmis();
    }, 30000);
  }

  verifierDemandesAmis(): void {
    if (!this.utilisateur?.id) return;

    this.travelService.getDemandesRecues(this.utilisateur.id).subscribe({
      next: (demandes: DemandeAmi[]) => {
        const nouvelles = demandes.filter(
          (d: DemandeAmi) => d.statut === 'EN_ATTENTE' && !this.demandesDejaVues.has(d.id)
        );
        if (nouvelles.length > 0) {
          this.demandesNotif = nouvelles;
          this.notifVisible = true;
          this.cdr.detectChanges();
        }
      },
      error: (err: HttpErrorResponse) => console.error('❌ Erreur API demandes:', err)
    });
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

  accepterDemande(demande: DemandeAmi): void {
    this.travelService.repondreDemandeAmi(demande.id, true).subscribe({
      next: () => {
        this.demandesDejaVues.add(demande.id);
        this.demandesNotif = this.demandesNotif.filter((d: DemandeAmi) => d.id !== demande.id);
        if (this.demandesNotif.length === 0) this.notifVisible = false;
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur accepter:', err);
        this.demandesDejaVues.add(demande.id);
        this.demandesNotif = this.demandesNotif.filter((d: DemandeAmi) => d.id !== demande.id);
        if (this.demandesNotif.length === 0) this.notifVisible = false;
        this.cdr.detectChanges();
      }
    });
  }

  refuserDemande(demande: DemandeAmi): void {
    this.travelService.repondreDemandeAmi(demande.id, false).subscribe({
      next: () => {
        this.demandesDejaVues.add(demande.id);
        this.demandesNotif = this.demandesNotif.filter((d: DemandeAmi) => d.id !== demande.id);
        if (this.demandesNotif.length === 0) this.notifVisible = false;
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur refuser:', err);
        this.demandesDejaVues.add(demande.id);
        this.demandesNotif = this.demandesNotif.filter((d: DemandeAmi) => d.id !== demande.id);
        if (this.demandesNotif.length === 0) this.notifVisible = false;
        this.cdr.detectChanges();
      }
    });
  }

  fermerNotif(demande: DemandeAmi): void {
    this.demandesDejaVues.add(demande.id);
    this.demandesNotif = this.demandesNotif.filter((d: DemandeAmi) => d.id !== demande.id);
    if (this.demandesNotif.length === 0) this.notifVisible = false;
    this.cdr.detectChanges();
  }

  verifierNotifsTrajets(): void {
    if (!this.utilisateur?.id) return;

    this.travelService.getNotificationsNonLues(this.utilisateur.id).subscribe({
      next: (notifs: NotificationApp[]) => {
        if (notifs.length > 0) {
          this.notifsTrajets = notifs;
          this.notifsTrajetVisible = true;
          this.cdr.detectChanges();
        }
      },
      error: (err: HttpErrorResponse) => console.error('❌ Erreur notifs trajets:', err)
    });
  }

  confirmerReservation(notif: NotificationApp): void {
    if (!notif.reservationId) return;
    this.travelService.confirmerReservation(notif.reservationId).subscribe({
      next: () => {
        this.fermerNotifTrajet(notif);
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur confirmation:', err);
        this.fermerNotifTrajet(notif);
      }
    });
  }

  fermerNotifTrajet(notif: NotificationApp): void {
    this.travelService.marquerNotifLue(notif.id).subscribe({
      next: () => {
        this.notifsTrajets = this.notifsTrajets.filter((n: NotificationApp) => n.id !== notif.id);
        if (this.notifsTrajets.length === 0) this.notifsTrajetVisible = false;
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur marquer-lue:', err.error);
        this.notifsTrajets = this.notifsTrajets.filter((n: NotificationApp) => n.id !== notif.id);
        if (this.notifsTrajets.length === 0) this.notifsTrajetVisible = false;
        this.cdr.detectChanges();
      }
    });
  }

  refuserReservation(notif: NotificationApp): void {
    if (!notif.reservationId) return;
    this.travelService.refuserReservation(notif.reservationId).subscribe({
      next: () => {
        this.fermerNotifTrajet(notif);
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur refus:', err);
        this.fermerNotifTrajet(notif);
      }
    });
  }

  ngOnDestroy(): void {
    if (this.notifInterval) clearInterval(this.notifInterval);
    if (this.notifsInterval) clearInterval(this.notifsInterval);
    if (this.timerBienvenue) clearTimeout(this.timerBienvenue); // 👈 AJOUTÉ
  }

  getIcon(type: string): string {
    switch (type) {
      case 'RESERVATION_DEMANDE': return '🙋';
      case 'RESERVATION_CONFIRMEE': return '🪑';
      case 'TRAJET_MODIFIE': return '✏️';
      case 'TRAJET_ANNULE': return '❌';
      case 'TRAJET_AUJOURD_HUI': return '📅';
      case 'AVIS_A_DONNER': return '⭐';
      case 'DEMANDE_AVIS': return '⭐';
      case 'NOUVEL_AVIS_RECU': return '🌟';
      default: return '🔔';
    }
  }

  getAvatarBg(type: string): string {
    switch (type) {
      case 'RESERVATION_DEMANDE': return '#FCEEDB';
      case 'TRAJET_AUJOURD_HUI': return '#E1F5EE';
      case 'NOUVEL_AVIS_RECU': return '#FDF3D9';
      default: return '#E6F1FB';
    }
  }

  getAvatarColor(type: string): string {
    switch (type) {
      case 'RESERVATION_DEMANDE': return '#BA7517';
      case 'RESERVATION_CONFIRMEE': return '#185FA5';
      case 'TRAJET_MODIFIE': return '#BA7517';
      case 'TRAJET_ANNULE': return '#A32D2D';
      case 'TRAJET_AUJOURD_HUI': return '#1D9E75';
      case 'AVIS_A_DONNER': return '#BA7517';
      case 'DEMANDE_AVIS': return '#BA7517';
      case 'NOUVEL_AVIS_RECU': return '#D4A72C';
      default: return '#185FA5';
    }
  }

  getAccentColor(type: string): string {
    switch (type) {
      case 'RESERVATION_DEMANDE': return '#BA7517';
      case 'TRAJET_AUJOURD_HUI': return '#1D9E75';
      case 'NOUVEL_AVIS_RECU': return '#D4A72C';
      default: return '#185FA5';
    }
  }

  getTitre(type: string): string {
    switch (type) {
      case 'RESERVATION_DEMANDE': return 'Demande de réservation';
      case 'RESERVATION_CONFIRMEE': return 'Réservation';
      case 'TRAJET_MODIFIE': return 'Trajet modifié';
      case 'TRAJET_ANNULE': return 'Trajet annulé';
      case 'TRAJET_AUJOURD_HUI': return 'Rappel trajet';
      case 'AVIS_A_DONNER': return 'Avis à donner';
      case 'DEMANDE_AVIS': return 'Avis à donner';
      case 'NOUVEL_AVIS_RECU': return 'Nouvel avis reçu';
      default: return 'Notification';
    }
  }

  // ↩️ Proposer le trajet retour juste après une publication
  retourPropose: any = null;

  onTrajetCree(): void {
    this.afficherNouveauTrajet = false;
    this.retourPropose = this.travelService.dernierTrajetPublie;
    this.chargerMesTrajets();
  }

  publierRetour(): void {
    const t = this.retourPropose;
    if (!t) return;
    this.travelService.prefillTrajet = {
      villeDepart: t.villeArrivee, latDepart: t.latArrivee, lngDepart: t.lngArrivee,
      villeArrivee: t.villeDepart, latArrivee: t.latDepart, lngArrivee: t.lngDepart,
      note: `↩️ Trajet retour : ${t.villeArrivee} → ${t.villeDepart}. Choisissez la date et l'heure du retour.`,
    };
    this.retourPropose = null;
    this.afficherNouveauTrajet = true;
    window.scrollTo({ top: 0 });
  }

  // 🙋 Un conducteur répond à la demande d'un passager
  proposerPourDemande(d: any): void {
    this.travelService.prefillTrajet = {
      villeDepart: d.villeDepart,
      villeArrivee: d.villeArrivee,
      note: `🙋 ${d.passagerPrenom} cherche ${d.nombrePlaces} place(s) le ${new Date(d.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${d.moment ? ' (' + d.moment + ')' : ''}. Choisissez les villes dans la liste, puis publiez : il sera prévenu automatiquement.`,
    };
    this.travelService.showTrips();
    this.afficherNouveauTrajet = true;
    window.scrollTo({ top: 0 });
  }

  onAnnulerNouveauTrajet(): void {
    this.afficherNouveauTrajet = false;
  }
  voirDetails(t: any): void {
    this.travelService.showSearch();
  }
  prochainsTrajets: any[] = [];
  chargerProchainsTrajets(): void {
    this.travelService.getAllTrajets().subscribe({
      next: (data: any[]) => {
        this.prochainsTrajets = (data ?? []).slice(0, 6);
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur chargement prochains trajets:', err);
        this.prochainsTrajets = [];
        this.cdr.detectChanges();
      }
    });
  }
  get estAdmin(): boolean {
    const r = localStorage.getItem('role');
    return r === 'ADMIN' || r === 'SUPER_ADMIN';
  }
  
}
