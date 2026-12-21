import { Injectable } from '@angular/core';
import { PageResponse } from '../page-response';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable, BehaviorSubject, of } from 'rxjs';
import { Utilisateur } from '../utilisateur';
import { DataLogin } from '../data-login';
import { DemandeAmi } from '../demande-ami';
import { TrajetUpdateRequest } from '../trajet-update-request';
import { TrajetCreateRequest } from '../trajet-create-request';
import { DemandeAmiRequest } from '../demande-ami-request';
import { NotificationApp } from '../notification-app';
import { Reservation } from '../reservation';
import { ReservationRequest } from '../reservation-request';
import { ConversationDto } from '../conversation-dto';
import { MessageDto } from '../message-dto';
import { Router } from '@angular/router';
import { environment } from '../../environments/environment';
import { PaiementRequest, Paiement } from '../paiement';
import { RechercheLangageTrajetResult } from '../recherche-langage-result';
import { ContactRequest } from '../contact-request';
import { ContactInfoResponse } from '../contact-info-response';
import { ContactMessageResponse } from '../contact-message-response';
import { AssistantChatRequest } from '../assistant-chat-request';
import { AssistantChatResponse } from '../assistant-chat-response';
import { AssistantConfirmRequest } from '../assistant-confirm-request';
import { map, catchError ,tap} from 'rxjs/operators';
import { SegmentRecherche } from '../segment-recherche';
import { AssistantQuota } from '../assistant-quota';
import { FiltresTrajet } from '../filtres-trajet';
import { ConversationResumeBackend } from '../conversation-resume-backend';

// 👇 AJOUTÉ — modèles de la page « Booster vos messages »
import {
  AssistantBoostInfos
} from '../assistant-boost-infos';
import{
AssistantBoostAchatRequest}from '../assistant-boost-achat-request'
import{AssistantBoostAchatReponse} from '../assistant-boost-achat-reponse'
export interface RechercheInitiale {
  texteDepart: string;
  texteArrivee: string;
  avecIA: boolean;
}

export interface Vehicule {
  id: number;
  marque: string;
  modele: string;
  couleur: string;
  immatriculation: string;
  nombrePlaces: number;
  proprietaireId: number;
  proprietaireNom: string;
  photoUrl?: string;
  annee?: number;
}

export interface LigneCheckout {
  reservationId: number;
  trajetId: number;
  montant: number;
  villeDepart?: string;
  villeArrivee?: string;
  nomConducteur?: string;
}

export interface CheckoutData {
  mode: 'unique' | 'groupe';
  methode: string;
  utilisateurId: number;
  items: LigneCheckout[];
}

// 👇 AJOUTÉ — type exporté pour être réutilisable dans les composants (home-detaill.ts etc.)
export type VueActive =
  | 'accueil'
  | 'search'
  | 'profile'
  | 'panier'
  | 'paiement'
  | 'detail'
  | 'trips'
  | 'messanger'
  | 'notifications'
  | 'admin'
  | 'frends'
  | 'reservations'
  |'carte'
  |'donnees'   // 👈 nouveau
  | 'contact'            // 👈 nouveau
  | 'cookies'            // 👈 nouveau
  | 'cgu'
  |'premium'
  |'assistant'| 'statistiques'; 
  

@Injectable({
  providedIn: 'root'
})
export class Service {
  private dernierReset = 0;
  private timerRefresh: any;
  private timerInactivite: any;
  private readonly DUREE_INACTIVITE_MS = 15 * 60 * 1000;
  private apiUrl = environment.apiUrl; // localhost:8082 en dev, URL Render/Koyeb en prod

  // Subjects
  private sidebarOpenSubject = new BehaviorSubject<boolean>(false);
  sidebarOpen$ = this.sidebarOpenSubject.asObservable();

  // 👇 MODIFIÉ — 'accueil' ajouté au type + valeur par défaut = 'accueil'
  private activeViewSubject = new BehaviorSubject<VueActive>('accueil');
  activeView$ = this.activeViewSubject.asObservable();

  private selectedTrajetIdSubject = new BehaviorSubject<number | null>(null);
  selectedTrajetId$ = this.selectedTrajetIdSubject.asObservable();

  constructor(private http: HttpClient, private router: Router) {}

  // ── 💡 METHODE CENTRALISÉE POUR LE TOKEN JWT ──
  private getAuthHeaders(): { headers: HttpHeaders } {
    const token = localStorage.getItem('token');
    return {
      headers: new HttpHeaders({
        'Authorization': `Bearer ${token}`
      })
    };
  }

  // ── MÉTHODES HTTP COMPTE / AUTH ──

  getVehiculesByUtilisateur(utilisateurId: number): Observable<Vehicule[]> {
    return this.http.get<Vehicule[]>(`${this.apiUrl}/vehicules/utilisateur/${utilisateurId}`);
  }

 

  user_dataill(email: string): Observable<Utilisateur> {
    return this.http.post<Utilisateur>(`${this.apiUrl}/user/utulisateurDetaille`, { email });
  }

  // 🔁 Trajets réguliers : prochaines dates d'une série, et réservation de plusieurs dates (abonnement)
  getTrajetsSerie(serieId: string): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/trajets/serie/${serieId}`);
  }

  reserverSerie(dto: { passagerId: number; serieId: string; trajetIds: number[]; toutesLesDates: boolean; nombrePlaces: number }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/api/reservations/serie`, dto, this.getAuthHeaders());
  }

  getTrajetById(id: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/trajets/${id}`);
  }

  getVehiculeById(id: number): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/vehicules/${id}`);
  }

  getAllTrajets(excludeConducteurId?: number): Observable<any> {
    let params = new HttpParams();
    if (excludeConducteurId != null) {
      params = params.set('excludeConducteurId', excludeConducteurId.toString());
    }
    return this.http.get(`${this.apiUrl}/trajets`, { params });
  }

  // ── MÉTHODES SIDEBAR & VUES ──
  openSidebar(): void { this.sidebarOpenSubject.next(true); }
  closeSidebar(): void { this.sidebarOpenSubject.next(false); }

  // 👇 AJOUTÉ — bascule vers la vue accueil (utilisé par navbar.goToHome())
  showAccueil(): void {
    this.activeViewSubject.next('accueil');
    this.closeSidebar();
  }

  showProfile(): void {
    this.activeViewSubject.next('profile');
    this.closeSidebar();
  }

  showSearch(): void {
    this.activeViewSubject.next('search');
    this.selectedTrajetIdSubject.next(null);
  }

  showTrips(): void {
    this.activeViewSubject.next('trips');
    this.closeSidebar();
  }

  // ── DEMANDES D'AMI & AMITIÉS ──
  envoyerDemandeAmi(request: DemandeAmiRequest): Observable<DemandeAmi> {
    return this.http.post<DemandeAmi>(`${this.apiUrl}/api/demandes-amis`, request);
  }

  getDemandesRecues(utilisateurId: number): Observable<DemandeAmi[]> {
    return this.http.get<DemandeAmi[]>(`${this.apiUrl}/api/demandes-amis/recues/${utilisateurId}`);
  }

  repondreDemandeAmi(demandeId: number, accepter: boolean): Observable<DemandeAmi> {
    return this.http.put<DemandeAmi>(`${this.apiUrl}/api/demandes-amis/${demandeId}/repondre?accepter=${accepter}`, {});
  }

  // ── NOTIFICATIONS ──
  getNotificationsNonLues(userId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/api/notifications/utilisateur/${userId}/non-lues`);
  }

  marquerNotifLue(id: number): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/api/notifications/${id}/marquer-lue`, {});
  }

  creerNotification(dto: { destinataireId: number; trajetId: number; type: string; message: string; }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/api/notifications`, dto);
  }

  getReservationsByTrajet(trajetId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/api/reservations/trajet/${trajetId}`);
  }

  supprimerReservation(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/api/reservations/${id}`);
  }

  confirmerReservation(id: number): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/api/reservations/${id}/confirmer`, {});
  }

  refuserReservation(id: number): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/api/reservations/${id}/refuser`, {});
  }

  getAllNotifications(userId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/api/notifications/utilisateur/${userId}`);
  }

  showNotifications(): void {
    this.activeViewSubject.next('notifications');
    this.closeSidebar();
  }

  confirmerNotification(notificationId: number): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/api/notifications/${notificationId}/confirmer`, {});
  }

  supprimerNotification(notificationId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/api/notifications/${notificationId}`);
  }

  // ── AMIS ──
  getAmis(userId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/user/${userId}/amis`, this.getAuthHeaders());
  }

  ajouterAmi(userId: number, amiId: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/user/amie/${userId}/${amiId}`, {});
  }

  supprimerAmitie(userId1: number, userId2: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/api/demandes-amis/amitie/${userId1}/${userId2}`);
  }

  getDemandesEnvoyees(userId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/api/demandes-amis/envoyees/${userId}`);
  }

  supprimerDemandeAmi(demandeId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/api/demandes-amis/${demandeId}`);
  }

  // ── MESSAGERIE ──
  envoyerMessage(dto: { expediteurId: number; destinataireId: number; contenu: string; reponseAId?: number | null }): Observable<MessageDto> {
    return this.http.post<MessageDto>(`${this.apiUrl}/api/messages`, dto, this.getAuthHeaders());
  }

  // taille : seulement les N derniers messages ; avantId : les messages plus anciens que celui-ci
  getConversation(userId1: number, userId2: number, taille?: number, avantId?: number): Observable<MessageDto[]> {
    let params = new HttpParams();
    if (taille) params = params.set('taille', taille);
    if (avantId) params = params.set('avantId', avantId);
    return this.http.get<MessageDto[]>(`${this.apiUrl}/api/messages/conversation/${userId1}/${userId2}`, {
      ...this.getAuthHeaders(),
      params,
    });
  }

  // Réaction 👍 ❤️ 😂… (même emoji une 2e fois = retirer)
  reagirMessage(messageId: number, emoji: string): Observable<{ emoji: string; utilisateurId: number }[]> {
    const params = new HttpParams().set('emoji', emoji);
    return this.http.post<{ emoji: string; utilisateurId: number }[]>(
      `${this.apiUrl}/api/messages/${messageId}/reaction`, {}, { ...this.getAuthHeaders(), params });
  }

  // « En train d'écrire… »
  signalerEcriture(destinataireId: number): Observable<any> {
    const params = new HttpParams().set('destinataireId', destinataireId);
    return this.http.post(`${this.apiUrl}/api/messages/ecriture`, {}, { ...this.getAuthHeaders(), params });
  }

  // Marque comme lus les messages reçus de "autreId" (message arrivé en temps réel)
  marquerMessagesLus(lecteurId: number, autreId: number): Observable<any> {
    const params = new HttpParams().set('lecteurId', lecteurId).set('autreId', autreId);
    return this.http.post(`${this.apiUrl}/api/messages/lus`, {}, { ...this.getAuthHeaders(), params });
  }

 

  getTotalMessagesNonLus(userId: number): Observable<{ total: number }> {
    return this.http.get<{ total: number }>(`${this.apiUrl}/api/messages/non-lus/${userId}`, this.getAuthHeaders());
  }

  modifierMessage(messageId: number, utilisateurId: number, contenu: string): Observable<MessageDto> {
    return this.http.put<MessageDto>(`${this.apiUrl}/api/messages/${messageId}?utilisateurId=${utilisateurId}`, { contenu }, this.getAuthHeaders());
  }

  supprimerMessage(messageId: number, utilisateurId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/api/messages/${messageId}?utilisateurId=${utilisateurId}`, this.getAuthHeaders());
  }

  // 👇 MODIFIÉ — typé avec VueActive au lieu de any
  setActiveView(view: VueActive) {
    this.activeViewSubject.next(view);
  }

  // ── 🛡️ SECTION ADMIN ──
  getTousLesUtilisateursPourAdmin(): Observable<Utilisateur[]> {
    return this.http.get<Utilisateur[]>(`${this.apiUrl}/user/admin/utilisateurs`, this.getAuthHeaders());
  }

  changerRoleUtilisateurParAdmin(id: number, nouveauRole: string): Observable<Utilisateur> {
    const params = new HttpParams().set('role', nouveauRole);
    return this.http.put<Utilisateur>(
      `${this.apiUrl}/user/admin/modifier-role/${id}`,
      null,
      {
        params: params,
        ...this.getAuthHeaders()
      }
    );
  }

  supprimerUtilisateurParAdmin(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/user/admin/utilisateur/${id}`, this.getAuthHeaders());
  }

  creerCompte(dto: Utilisateur): Observable<Utilisateur> {
    return this.http.post<Utilisateur>(`${this.apiUrl}/user/creerCompte`, dto);
  }

  modifierUtilisateur(id: number, utilisateur: Partial<Utilisateur>): Observable<Utilisateur> {
    return this.http.put<Utilisateur>(`${this.apiUrl}/user/modifier/${id}`, utilisateur, this.getAuthHeaders());
  }

  

  creerVehicule(vehicule: Partial<Vehicule>): Observable<Vehicule> {
    return this.http.post<Vehicule>(`${this.apiUrl}/vehicules`, vehicule, this.getAuthHeaders());
  }

  modifierVehicule(id: number, vehicule: Partial<Vehicule>): Observable<Vehicule> {
    return this.http.put<Vehicule>(`${this.apiUrl}/vehicules/${id}`, vehicule, this.getAuthHeaders());
  }

  supprimerVehicule(id: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/vehicules/${id}`, this.getAuthHeaders());
  }

  createReservation(reservation: ReservationRequest): Observable<Reservation> {
    return this.http.post<Reservation>(`${this.apiUrl}/api/reservations`, reservation, this.getAuthHeaders());
  }

  demanderResetPassword(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/user/mot-de-passe-oublie`, { email });
  }

  reinitialiserMotDePasse(token: string, nouveauMotDePasse: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.apiUrl}/user/reinitialiser-mot-de-passe`, { token, nouveauMotDePasse });
  }

  saveTokens(accessToken: string, refreshToken: string, expiresIn: number): void {
    localStorage.setItem('token', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    const expirationDate = Date.now() + expiresIn;
    localStorage.setItem('expirationDate', expirationDate.toString());
    console.log('✅ Tokens sauvegardés. Access token expire dans (ms):', expiresIn);
    this.planifierRefresh(expiresIn);
    this.reinitialiserTimerInactivite();
  }

  planifierRefresh(expiresIn: number): void {
    clearTimeout(this.timerRefresh);
    const delai = expiresIn - 30000;

    console.log('🕐 Refresh programmé dans (ms):', delai > 0 ? delai : 0);

    this.timerRefresh = setTimeout(() => {
      console.log('🔄 Déclenchement automatique du refresh...');
      this.rafraichirToken();
    }, delai > 0 ? delai : 0);
  }

  rafraichirToken(): void {
    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) {
      console.warn('⚠️ Pas de refreshToken en storage -> déconnexion');
      this.deconnexionForcee();
      return;
    }

    this.http.post<any>(`${this.apiUrl}/user/refresh-token`, { refreshToken })
      .subscribe({
        next: (res) => {
          console.log('✅ Nouveau accessToken reçu via refresh');
          this.saveTokens(res.accessToken, res.refreshToken, res.expiresIn);
        },
        error: (err) => {
          // Serveur endormi ou injoignable (Render gratuit) : on ne déconnecte pas,
          // on réessaie dans 30 secondes. Seul un refus réel du jeton déconnecte.
          if (err?.status === 0 || err?.status >= 500) {
            console.warn('⏳ Serveur indisponible pendant le refresh, nouvel essai dans 30 s');
            clearTimeout(this.timerRefresh);
            this.timerRefresh = setTimeout(() => this.rafraichirToken(), 30000);
            return;
          }
          console.error('❌ Échec du refresh -> déconnexion forcée', err);
          this.deconnexionForcee();
        }
      });
  }

  deconnexionForcee(): void {
    clearTimeout(this.timerRefresh);
    clearTimeout(this.timerInactivite);
    localStorage.clear();
    console.warn('🚪 Déconnexion forcée, redirection vers /login');
    this.router.navigate(['/login']);
  }

  demarrerSurveillanceInactivite(): void {
    this.reinitialiserTimerInactivite();

    ['click', 'mousemove', 'keydown', 'scroll', 'touchstart'].forEach(event => {
      window.addEventListener(event, () => this.reinitialiserTimerInactivite());
    });
  }

  private reinitialiserTimerInactivite(): void {
    const maintenant = Date.now();
    if (maintenant - this.dernierReset < 5000) return;
    this.dernierReset = maintenant;

    if (!localStorage.getItem('token')) return;

    clearTimeout(this.timerInactivite);
    this.timerInactivite = setTimeout(() => {
      console.warn('⏰ Inactivité détectée (15 min) -> déconnexion automatique');
      this.deconnexionPourInactivite();
    }, this.DUREE_INACTIVITE_MS);
  }

  private deconnexionPourInactivite(): void {
    const refreshToken = localStorage.getItem('refreshToken');

    if (refreshToken) {
      this.http.post(`${this.apiUrl}/user/logout`, { refreshToken }).subscribe({
        complete: () => this.deconnexionForcee(),
        error: () => this.deconnexionForcee()
      });
    } else {
      this.deconnexionForcee();
    }
  }

  uploaderPhotoProfil(userId: number, fichier: File): Observable<{ photoUrl: string }> {
    const formData = new FormData();
    formData.append('photo', fichier);

    const token = localStorage.getItem('token');
    const headers = new HttpHeaders({ 'Authorization': `Bearer ${token}` });

    return this.http.post<{ photoUrl: string }>(
      `${this.apiUrl}/user/${userId}/photo`,
      formData,
      { headers }
    );
  }

  getPhotoUrl(photoUrl: string | null | undefined): string {
    if (!photoUrl) return 'user.png';

    if (photoUrl.startsWith('http://') || photoUrl.startsWith('https://')) {
      return photoUrl;
    }

    const base = this.apiUrl.endsWith('/') ? this.apiUrl.slice(0, -1) : this.apiUrl;
    const path = photoUrl.startsWith('/') ? photoUrl : `/${photoUrl}`;

    return `${base}${path}`;
  }

  uploaderPhotoVehicule(vehiculeId: number, fichier: File): Observable<{ photoUrl: string }> {
    const formData = new FormData();
    formData.append('photo', fichier);

    const token = localStorage.getItem('token');
    const headers = new HttpHeaders({ 'Authorization': `Bearer ${token}` });

    return this.http.post<{ photoUrl: string }>(
      `${this.apiUrl}/vehicules/${vehiculeId}/photo`,
      formData,
      { headers }
    );
  }

  getSuggestions(userId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/user/${userId}/suggestions`, this.getAuthHeaders());
  }

  rechercherUtilisateurs(motCle: string, page: number = 0, taille: number = 10): Observable<PageResponse<Utilisateur>> {
    const params = new HttpParams()
      .set('q', motCle)
      .set('page', page.toString())
      .set('taille', taille.toString());

    const token = localStorage.getItem('token');
    const headers = new HttpHeaders({ 'Authorization': `Bearer ${token}` });

    return this.http.get<PageResponse<Utilisateur>>(`${this.apiUrl}/user/recherche`, { params, headers });
  }

  geocoderVille(query: string): Observable<any[]> {
    if (!query || query.trim().length < 2) {
      return of([]);
    }

    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json` +
      `?access_token=${environment.mapboxToken}&country=TN&language=fr&limit=6` +
      `&types=poi,address,place,locality,neighborhood` +
      `&proximity=10.1815,36.8065` +
      `&autocomplete=true` +
      `&fuzzyMatch=true`;

    return this.http.get<any>(url).pipe(
      map(res => res.features || []),
      catchError(() => of([]))
    );
  }

  reverseGeocoder(lat: number, lng: number): Observable<string> {
    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json` +
      `?access_token=${environment.mapboxToken}&language=fr&types=poi,address,place`;

    return this.http.get<any>(url).pipe(
      map(res => {
        const feature = res.features?.[0];
        return feature ? feature.place_name : `Position (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
      }),
      catchError(() => of(`Position (${lat.toFixed(4)}, ${lng.toFixed(4)})`))
    );
  }

  creerPaiement(paiement: PaiementRequest): Observable<Paiement> {
    return this.http.post<Paiement>(`${this.apiUrl}/api/paiements`, paiement, this.getAuthHeaders());
  }

  getPaiementById(id: number): Observable<Paiement> {
    return this.http.get<Paiement>(`${this.apiUrl}/api/paiements/${id}`, this.getAuthHeaders());
  }

  getPaiementsByUtilisateur(utilisateurId: number): Observable<Paiement[]> {
    return this.http.get<Paiement[]>(`${this.apiUrl}/api/paiements/utilisateur/${utilisateurId}`, this.getAuthHeaders());
  }

  rembourserPaiement(id: number): Observable<Paiement> {
    return this.http.put<Paiement>(`${this.apiUrl}/api/paiements/${id}/rembourser`, {}, this.getAuthHeaders());
  }

  showReservations(): void {
    this.activeViewSubject.next('reservations');
    this.closeSidebar();
  }

  // ↩️ Annulation par le passager (en attente ou confirmée) : le conducteur est prévenu
  annulerReservationPassager(passagerId: number, reservationId: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/api/reservations/passager/${passagerId}/${reservationId}/annuler`, {}, this.getAuthHeaders());
  }

  annulerReservationEnAttente(passagerId: number, reservationId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/api/reservations/passager/${passagerId}/${reservationId}`, this.getAuthHeaders());
  }

  

  getUserById(id: number): Observable<Utilisateur> {
    return this.http.get<Utilisateur>(`${this.apiUrl}/user/chercher/${id}`, this.getAuthHeaders());
  }

  getTrajetsByConducteur(conducteurId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/trajets/conducteur/${conducteurId}`, this.getAuthHeaders());
  }

  showPanier(): void {
    this.setActiveView('panier');
  }

  getReservationsByPassager(passagerId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/api/reservations/passager/${passagerId}`, this.getAuthHeaders());
  }

  private checkoutDataSubject = new BehaviorSubject<CheckoutData | null>(null);
  checkoutData$ = this.checkoutDataSubject.asObservable();

  getCheckoutData(): CheckoutData | null {
    return this.checkoutDataSubject.value;
  }

  clearCheckoutData(): void {
    this.checkoutDataSubject.next(null);
  }

  lancerCheckout(data: CheckoutData): void {
    this.checkoutDataSubject.next(data);
    this.activeViewSubject.next('paiement');
  }

  private utilisateurConnecteSubject = new BehaviorSubject<Utilisateur | null>(null);
  utilisateurConnecte$ = this.utilisateurConnecteSubject.asObservable();

  setUtilisateurConnecte(u: Utilisateur): void {
    this.utilisateurConnecteSubject.next(u);
  }

  getUtilisateurConnecte(): Utilisateur | null {
    return this.utilisateurConnecteSubject.value;
  }

  rechercherParLangageNaturelAvecDestination(
    texteDepart: string,
    texteArrivee: string,
    maxDeviationKm: number = 5
  ): Observable<RechercheLangageTrajetResult> {
    const body = {
      texteDepart,
      texteArrivee,
      maxDeviationKm: maxDeviationKm.toString()
    };
    return this.http.post<RechercheLangageTrajetResult>(
      `${this.apiUrl}/trajets/recherche-langage-naturel-trajet`,
      body
    );
  }

  private segmentSelectionneSubject = new BehaviorSubject<SegmentRecherche | null>(null);
  segmentSelectionne$ = this.segmentSelectionneSubject.asObservable();

  setSegmentSelectionne(segment: SegmentRecherche | null): void {
    this.segmentSelectionneSubject.next(segment);
  }

  getSegmentSelectionne(): SegmentRecherche | null {
    return this.segmentSelectionneSubject.value;
  }

  rechercherSansIA(
    texteDepart: string,
    texteArrivee: string,
    maxDeviationKm: number = 5
  ): Observable<RechercheLangageTrajetResult> {
    const body = {
      texteDepart,
      texteArrivee,
      maxDeviationKm: maxDeviationKm.toString()
    };
    return this.http.post<RechercheLangageTrajetResult>(
      `${this.apiUrl}/trajets/recherche-sans-ia`,
      body
    );
  }

  rechercherAvecIA(
    texteDepart: string,
    texteArrivee: string,
    maxDeviationKm: number = 5
  ): Observable<RechercheLangageTrajetResult> {
    const body = {
      texteDepart,
      texteArrivee,
      maxDeviationKm: maxDeviationKm.toString()
    };
    return this.http.post<RechercheLangageTrajetResult>(
      `${this.apiUrl}/trajets/recherche-avec-ia`,
      body
    );
  }

  private rechercheInitialeSubject = new BehaviorSubject<RechercheInitiale | null>(null);
  rechercheInitiale$ = this.rechercheInitialeSubject.asObservable();

  lancerRechercheDepuisAccueil(texteDepart: string, texteArrivee: string, avecIA: boolean = false): void {
    this.rechercheInitialeSubject.next({ texteDepart, texteArrivee, avecIA });
    this.activeViewSubject.next('search');
  }

  clearRechercheInitiale(): void {
    this.rechercheInitialeSubject.next(null);
  }

  showTrajetDetail(id: number, rechercheInfo?: SegmentRecherche | null): void {
    this.setSegmentSelectionne(rechercheInfo ?? null);
    this.selectedTrajetIdSubject.next(id);
    this.activeViewSubject.next('detail');
  }
  // ── Recherche de conversations ──

getConversations(userId: number) {
  return this.http.get<ConversationDto[]>(`${this.apiUrl}/api/messages/conversations/${userId}`, this.getAuthHeaders());
}
rechercherConversations(userId: number, motCle: string) {
  let params = new HttpParams();
  if (motCle && motCle.trim().length > 0) {
    params = params.set('motCle', motCle.trim());
  }

  return this.http.get<ConversationDto[]>(
    `${this.apiUrl}/api/messages/conversations/${userId}/recherche`,
    { ...this.getAuthHeaders(), params }
  );
}
showCarteInteractive(): void {
  this.activeViewSubject.next('carte');
  this.closeSidebar();
}
modifierAvis(avisId: number, dto: { note: number; commentaire: string; notePonctualite?: number; noteConduite?: number; noteProprete?: number }): Observable<any> {
  return this.http.put<any>(`${this.apiUrl}/api/avis/${avisId}`, dto, this.getAuthHeaders());
}
creerAvis(dto: { auteurId: number; destinataireId: number; trajetId?: number; note: number; commentaire: string; notePonctualite?: number; noteConduite?: number; noteProprete?: number }): Observable<any> {
  return this.http.post<any>(`${this.apiUrl}/api/avis`, dto, this.getAuthHeaders());
}
// 🆕 Vérifier l'email via le token reçu par lien (GET avec query param)
verifierEmail(token: string): Observable<any> {
  return this.http.get(`${this.apiUrl}/user/verifier-email`, {
    params: { token }
  });
}

// 🆕 Renvoyer l'email de vérification (si lien expiré ou perdu)
renvoyerVerification(email: string, options: any = {}): Observable<any> {
  return this.http.post(`${this.apiUrl}/user/renvoyer-verification`, { email }, options);
}
login(dto: DataLogin): Observable<any> {
  return this.http.post(`${this.apiUrl}/user/existe`, dto);
} 
verifierStatutEmail(email: string): Observable<{ estVerifie: boolean }> {
  return this.http.get<{ estVerifie: boolean }>(`${this.apiUrl}/user/statut-verification`, {
    params: { email }
  });
}


envoyerMessageContact(dto: ContactRequest): Observable<ContactMessageResponse> {
  return this.http.post<ContactMessageResponse>(`${this.apiUrl}/api/contact`, dto, this.getAuthHeaders());
}

// 🆕 GET /api/contact/coordonnees — public, pas besoin de token
getCoordonneesContact(): Observable<ContactInfoResponse> {
  return this.http.get<ContactInfoResponse>(`${this.apiUrl}/api/contact/coordonnees`);
}
// ── MESSAGERIE VOCALE ──

envoyerMessageVocal(
  expediteurId: number,
  destinataireId: number,
  audio: Blob,
  dureeSecondes: number
): Observable<MessageDto> {
  const formData = new FormData();
  formData.append('audio', audio, `vocal-${Date.now()}.webm`);

  const token = localStorage.getItem('token');
  const headers = new HttpHeaders({ 'Authorization': `Bearer ${token}` });

  const params = new HttpParams()
    .set('expediteurId', expediteurId.toString())
    .set('destinataireId', destinataireId.toString())
    .set('duree', dureeSecondes.toString());

  return this.http.post<MessageDto>(
    `${this.apiUrl}/api/messages/vocal`,
    formData,
    { headers, params }
  );
}

envoyerMessageVocalGroupe(
  groupeId: number,
  auteurId: number,
  audio: Blob,
  dureeSecondes: number
): Observable<any> {
  const formData = new FormData();
  formData.append('audio', audio, `vocal-${Date.now()}.webm`);

  const token = localStorage.getItem('token');
  const headers = new HttpHeaders({ 'Authorization': `Bearer ${token}` });

  const params = new HttpParams()
    .set('groupeId', groupeId.toString())
    .set('auteurId', auteurId.toString())
    .set('duree', dureeSecondes.toString());

  return this.http.post<any>(
    `${this.apiUrl}/api/messages/groupe/vocal`,
    formData,
    { headers, params }
  );
}

getAudioUrl(audioUrl: string | null | undefined): string {
  if (!audioUrl) return '';
  if (audioUrl.startsWith('http://') || audioUrl.startsWith('https://')) {
    return audioUrl;
  }
  const base = this.apiUrl.endsWith('/') ? this.apiUrl.slice(0, -1) : this.apiUrl;
  const path = audioUrl.startsWith('/') ? audioUrl : `/${audioUrl}`;
  return `${base}${path}`;
}
getCookiePreferences(anonymousId: string): Observable<any> {
  return this.http.get<any>(`${this.apiUrl}/api/cookies/preferences`, {
    params: { anonymousId },
    withCredentials: true
  }).pipe(
    catchError(() => of(null))
  );
}

saveCookiePreferences(prefs: any): Observable<any> {
  return this.http.post<any>(`${this.apiUrl}/api/cookies/preferences`, prefs, {
    withCredentials: true
  });
}
getStatutCgu(anonymousId: string): Observable<any> {
  return this.http.get<any>(`${this.apiUrl}/api/cgu/statut`, {
    params: { anonymousId },
    withCredentials: true
  }).pipe(catchError(() => of(null)));
}

accepterCgu(anonymousId: string): Observable<any> {
  return this.http.post<any>(`${this.apiUrl}/api/cgu/accepter`, { anonymousId }, { withCredentials: true });
}

telechargerCguPdf(): Observable<Blob> {
  return this.http.get(`${this.apiUrl}/api/cgu/pdf`, {
    withCredentials: true,
    responseType: 'blob'
  });
}
showDonnees(): void {
  this.activeViewSubject.next('donnees');
  this.closeSidebar();
}

showContact(): void {
  this.activeViewSubject.next('contact');
  this.closeSidebar();
}

showCookies(): void {
  this.activeViewSubject.next('cookies');
  this.closeSidebar();
}

showConditions(): void {
  this.activeViewSubject.next('cgu');
  this.closeSidebar();
}
getMesDonnees(): Observable<any> {
  return this.http.get<any>(`${this.apiUrl}/api/user/mes-donnees`, this.getAuthHeaders());
}

exporterMesDonnees(): Observable<Blob> {
  const token = localStorage.getItem('token');
  const headers = new HttpHeaders({ 'Authorization': `Bearer ${token}` });
  return this.http.get(`${this.apiUrl}/api/user/export`, {
    headers,
    responseType: 'blob'
  });
}

supprimerMonCompte(): Observable<any> {
  return this.http.post<any>(`${this.apiUrl}/api/user/supprimer-compte`, {}, this.getAuthHeaders());
}
  // ── ASSISTANT IA (Rafik) ──

  
  // ── BLACKLIST ──
bloquerUtilisateur(utilisateurId: number, utilisateurBloqueId: number): Observable<any> {
  return this.http.post<any>(
    `${this.apiUrl}/api/blacklist/${utilisateurId}/bloquer/${utilisateurBloqueId}`,
    {},
    this.getAuthHeaders()
  );
}

debloquerUtilisateur(utilisateurId: number, utilisateurBloqueId: number): Observable<any> {
  return this.http.delete(
    `${this.apiUrl}/api/blacklist/${utilisateurId}/debloquer/${utilisateurBloqueId}`,
    this.getAuthHeaders()
  );
}

getBlacklist(utilisateurId: number): Observable<any[]> {
  return this.http.get<any[]>(`${this.apiUrl}/api/blacklist/${utilisateurId}`, this.getAuthHeaders());
}

estUtilisateurBloque(utilisateurId: number, utilisateurBloqueId: number): Observable<boolean> {
  return this.http.get<boolean>(
    `${this.apiUrl}/api/blacklist/${utilisateurId}/est-bloque/${utilisateurBloqueId}`,
    this.getAuthHeaders()
  );
}
  // ── ASSISTANT IA (Rafik) ──

  private conversationIdAssistantSubject = new BehaviorSubject<number | null>(null);
  conversationIdAssistant$ = this.conversationIdAssistantSubject.asObservable();

  // Quota du jour (messages restants avec Rafik)
  private quotaAssistantSubject = new BehaviorSubject<AssistantQuota | null>(null);
  quotaAssistant$ = this.quotaAssistantSubject.asObservable();

  getConversationIdAssistant(): number | null {
    return this.conversationIdAssistantSubject.value;
  }

  setConversationIdAssistant(id: number | null): void {
    this.conversationIdAssistantSubject.next(id);
  }

  showAssistant(): void {
    this.activeViewSubject.next('assistant');
    this.closeSidebar();
    this.rafraichirQuotaAssistant();
  }

  reinitialiserConversationAssistant(): void {
    this.conversationIdAssistantSubject.next(null);
  }

  getQuotaAssistant(): Observable<AssistantQuota> {
    return this.http.get<AssistantQuota>(
      `${this.apiUrl}/api/assistant/quota`,
      this.getAuthHeaders()
    );
  }

  rafraichirQuotaAssistant(): void {
    if (!localStorage.getItem('token')) return;
    this.getQuotaAssistant().subscribe({
      next: (q) => this.quotaAssistantSubject.next(q),
      error: () => { /* on garde l'ancienne valeur si l'appel échoue */ }
    });
  }

  private surReponseAssistant(res: AssistantChatResponse): void {
    if (res && res.conversationId != null) {
      this.setConversationIdAssistant(res.conversationId);
    }
    this.rafraichirQuotaAssistant();
  }

  envoyerMessageAssistant(message: string, conversationId: number | null = null): Observable<AssistantChatResponse> {
    const body: AssistantChatRequest = { conversationId, message };
    return this.http.post<AssistantChatResponse>(
      `${this.apiUrl}/api/assistant/chat`,
      body,
      this.getAuthHeaders()
    ).pipe(tap(res => this.surReponseAssistant(res)));
  }

  confirmerActionAssistant(conversationId: number, actionId: string, confirmer: boolean): Observable<AssistantChatResponse> {
    const body: AssistantConfirmRequest = { conversationId, actionId, confirmer };
    return this.http.post<AssistantChatResponse>(
      `${this.apiUrl}/api/assistant/confirm`,
      body,
      this.getAuthHeaders()
    );
  }

  envoyerMessageVocalAssistant(
    audio: Blob,
    conversationId: number | null = null
  ): Observable<AssistantChatResponse> {
    const formData = new FormData();
    formData.append('audio', audio, `vocal-assistant-${Date.now()}.webm`);

    const token = localStorage.getItem('token');
    const headers = new HttpHeaders({ 'Authorization': `Bearer ${token}` });

    let params = new HttpParams();
    if (conversationId != null) {
      params = params.set('conversationId', conversationId.toString());
    }

    return this.http.post<AssistantChatResponse>(
      `${this.apiUrl}/api/assistant/chat-audio`,
      formData,
      { headers, params }
    ).pipe(tap(res => this.surReponseAssistant(res)));
  }

 

  obtenirMessagesConversation(conversationId: number) {
    return this.http.get<any[]>(
      `${this.apiUrl}/api/assistant/conversations/${conversationId}/messages`,
      this.getAuthHeaders()
    );
  }

  // ── ASSISTANT IA : BOOST DE MESSAGES (page « Booster vos messages ») ──

  // 👇 AJOUTÉ — ouvre la page Boost (bouton « Passer au premium » de la modale de quota)
  showPremium(): void {
    this.activeViewSubject.next('premium');
    this.closeSidebar();
  }

  // 👇 AJOUTÉ — offre du moment (réduction + compteur), quota et infos de la page
  getInfosBoost(): Observable<AssistantBoostInfos> {
    return this.http.get<AssistantBoostInfos>(
      `${this.apiUrl}/api/assistant/boost`,
      this.getAuthHeaders()
    );
  }

  // 👇 AJOUTÉ — achète N packs de +10 messages au prix de l'offre affichée.
  // Le serveur répond 409 si la réduction a changé entre-temps : le composant doit alors recharger getInfosBoost().
  acheterBoost(offreId: number | null, nombrePacks: number = 1): Observable<AssistantBoostAchatReponse> {
    const body: AssistantBoostAchatRequest = { offreId, nombrePacks };
    return this.http.post<AssistantBoostAchatReponse>(
      `${this.apiUrl}/api/assistant/boost/acheter`,
      body,
      this.getAuthHeaders()
    ).pipe(tap(() => this.rafraichirQuotaAssistant())); // met à jour le compteur « X / 30 messages restants »
  }
    // 👇 AJOUTÉ — GET /trajets/filtrer (carte interactive)
    filtrerTrajets(filtres: FiltresTrajet, excludeConducteurId?: number): Observable<any[]> {
      let params = new HttpParams();
  
      if (filtres.dateMin)   params = params.set('dateMin', filtres.dateMin);
      if (filtres.dateMax)   params = params.set('dateMax', filtres.dateMax);
      if (filtres.heureMin)  params = params.set('heureMin', filtres.heureMin);
      if (filtres.heureMax)  params = params.set('heureMax', filtres.heureMax);
      if (filtres.noteMin != null)   params = params.set('noteMin', filtres.noteMin.toString());
      if (filtres.prixMax != null)   params = params.set('prixMax', filtres.prixMax.toString());
      if (filtres.placesMin != null) params = params.set('placesMin', filtres.placesMin.toString());
      if (excludeConducteurId != null) {
        params = params.set('excludeConducteurId', excludeConducteurId.toString());
      }
  
      return this.http.get<any[]>(`${this.apiUrl}/trajets/filtrer`, { params });
    }
    // 👇 AJOUTÉ: avis laissés par les passagers pour un trajet
  getAvisParTrajet(trajetId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/api/avis/trajet/${trajetId}`, this.getAuthHeaders());
  }
  supprimerConversationAssistant(conversationId: number): Observable<void> {
    return this.http.delete<void>(
      `${this.apiUrl}/api/assistant/conversations/${conversationId}`,
      this.getAuthHeaders()
    ).pipe(
      tap(() => {
        if (this.getConversationIdAssistant() === conversationId) {
          this.setConversationIdAssistant(null);
        }
      })
    );
  }

  // Renomme une conversation. Le backend renvoie { id, titre }.
 
  
  listerConversationsAssistant(): Observable<ConversationResumeBackend[]> {
    return this.http.get<ConversationResumeBackend[]>(
      `${this.apiUrl}/api/assistant/conversations`,
      this.getAuthHeaders()
    );
  }
  renommerConversationAssistant(conversationId: number, titre: string): Observable<ConversationResumeBackend> {
    return this.http.put<ConversationResumeBackend>(
      `${this.apiUrl}/api/assistant/conversations/${conversationId}/titre`,
      { titre },
      this.getAuthHeaders()
    );
  }
  private trajetsModifiesSubject = new BehaviorSubject<number>(0);
trajetsModifies$ = this.trajetsModifiesSubject.asObservable();
notifierTrajetsModifies(): void {
  this.trajetsModifiesSubject.next(this.trajetsModifiesSubject.value + 1);
}
creerTrajet(trajet: TrajetCreateRequest): Observable<any> {
  return this.http.post<any>(`${this.apiUrl}/trajets`, trajet, this.getAuthHeaders())
    .pipe(tap(() => {
      this.dernierTrajetPublie = trajet;
      this.notifierTrajetsModifies();
    }));
}

// ↩️ Trajet retour en 1 clic / 🙋 réponse à une demande : le formulaire « Publier » est prérempli
dernierTrajetPublie: TrajetCreateRequest | null = null;
prefillTrajet: {
  villeDepart: string; latDepart?: number | null; lngDepart?: number | null;
  villeArrivee: string; latArrivee?: number | null; lngArrivee?: number | null;
  note?: string;
} | null = null;

// 🎉 Événements
getEvenements(): Observable<any[]> {
  return this.http.get<any[]>(`${this.apiUrl}/api/evenements`);
}

getTrajetsEvenement(id: number): Observable<any[]> {
  return this.http.get<any[]>(`${this.apiUrl}/api/evenements/${id}/trajets`);
}

creerEvenement(e: { nom: string; ville: string; date: string; emoji?: string }): Observable<any> {
  return this.http.post<any>(`${this.apiUrl}/api/evenements`, e, this.getAuthHeaders());
}

supprimerEvenement(id: number): Observable<any> {
  return this.http.delete(`${this.apiUrl}/api/evenements/${id}`, this.getAuthHeaders());
}

// 🎫 Embarquement (conducteur)
getListeEmbarquement(trajetId: number): Observable<any[]> {
  return this.http.get<any[]>(`${this.apiUrl}/api/reservations/trajet/${trajetId}/embarquement`, this.getAuthHeaders());
}

validerCodeEmbarquement(trajetId: number, code: string): Observable<any> {
  return this.http.post<any>(`${this.apiUrl}/api/reservations/trajet/${trajetId}/embarquement`, { code }, this.getAuthHeaders());
}

marquerPresence(reservationId: number, present: boolean): Observable<any> {
  return this.http.post<any>(`${this.apiUrl}/api/reservations/${reservationId}/presence?present=${present}`, {}, this.getAuthHeaders());
}

// 🙋 Demandes de trajet des passagers
getDemandesTrajet(depart?: string, arrivee?: string): Observable<any[]> {
  const params: string[] = [];
  if (depart) params.push('depart=' + encodeURIComponent(depart));
  if (arrivee) params.push('arrivee=' + encodeURIComponent(arrivee));
  return this.http.get<any[]>(`${this.apiUrl}/api/demandes-trajet${params.length ? '?' + params.join('&') : ''}`, this.getAuthHeaders());
}

getMesDemandesTrajet(): Observable<any[]> {
  return this.http.get<any[]>(`${this.apiUrl}/api/demandes-trajet/mes`, this.getAuthHeaders());
}

creerDemandeTrajet(dto: { villeDepart: string; villeArrivee: string; date: string; moment?: string; nombrePlaces?: number; message?: string }): Observable<any> {
  return this.http.post<any>(`${this.apiUrl}/api/demandes-trajet`, dto, this.getAuthHeaders());
}

supprimerDemandeTrajet(id: number): Observable<any> {
  return this.http.delete(`${this.apiUrl}/api/demandes-trajet/${id}`, this.getAuthHeaders());
}

modifierTrajet(id: number, trajet: TrajetUpdateRequest): Observable<any> {
  return this.http.put<any>(`${this.apiUrl}/trajets/${id}`, trajet, this.getAuthHeaders())
    .pipe(tap(() => this.notifierTrajetsModifies()));
}

supprimerTrajet(id: number): Observable<any> {
  return this.http.delete(`${this.apiUrl}/trajets/${id}`, this.getAuthHeaders())
    .pipe(tap(() => this.notifierTrajetsModifies()));
}
private estAdmin(): boolean {
  const r = localStorage.getItem('role');
  return r === 'ADMIN' || r === 'SUPER_ADMIN';
}

showStatistiques(): void {
  if (!this.estAdmin()) {
    this.activeViewSubject.next('accueil');
    return;
  }
  this.activeViewSubject.next('statistiques');
  this.closeSidebar();
}

getStatsAdmin(): Observable<any> {
  return this.http.get<any>(`${this.apiUrl}/api/stats/admin`, this.getAuthHeaders());
}

// Une seule version : n'envoie le token que s'il existe (évite "Bearer null" pour les visiteurs)
enregistrerVuePage(page: string): Observable<any> {
  const token = localStorage.getItem('token');
  const options = token
    ? { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) }
    : {};
  return this.http.post(`${this.apiUrl}/api/stats/page-vue`, { page }, options);
}
}
