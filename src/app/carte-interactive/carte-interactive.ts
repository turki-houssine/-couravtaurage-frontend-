import { Component, OnInit, OnDestroy, AfterViewInit, ChangeDetectorRef, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';
import { Subscription } from 'rxjs';
import { Service } from '../service/service';
import { environment } from '../../environments/environment';
import { LigneTrajet } from '../ligne-trajet';
import { FiltresTrajet } from '../filtres-trajet';

const iconDepart = L.icon({
  iconRetinaUrl: 'leaflet/marker-icon-2x.png',
  iconUrl: 'leaflet/marker-icon.png',
  shadowUrl: 'leaflet/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

@Component({
  selector: 'app-carte-interactive',
  standalone: true,
  imports: [CommonModule,FormsModule],
  templateUrl: './carte-interactive.html',
  styleUrls: ['./carte-interactive.css']
})
export class CarteInteractiveComponent implements OnInit, OnDestroy, AfterViewInit {
  // 📱 Sur téléphone, les filtres sont repliés pour laisser la place à la carte
  filtresOuverts = false;


  @ViewChild('mapContainer', { static: true }) mapContainer!: ElementRef;
  private abonnementTrajets?: Subscription;
  trajets: any[] = [];
  chargement = true;
  erreur = '';
  // Valeurs des filtres
  dateDebut = '';          // 'YYYY-MM-DD'
  dateFin = '';
  heureMin = '';           // 'HH:mm'
  heureMax = '';
  noteMin: number | null = null;
  prixMax: number | null = null;
  placesMin: number | null = null;
  readonly etoilesChoix = [1, 2, 3, 4, 5];
  private map!: L.Map;
  private markers: L.Marker[] = [];

  // Id de l'utilisateur connecté : ses propres trajets sont exclus de la carte
  private utilisateurId: number | null = null;
  private premierChargementFait = false;
  private rechercheIdEnCours = false;
  private abonnementUtilisateur?: Subscription;

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.abonnementUtilisateur = this.service.utilisateurConnecte$.subscribe((u) => {
      const id = u?.id ?? null;
      if (id != null) {
        this.definirUtilisateur(Number(id));
      } else if (!this.premierChargementFait && !this.rechercheIdEnCours) {
        this.retrouverUtilisateurDepuisToken();
      }
    });
  
    // Recharge quand un trajet est créé/modifié/supprimé (formulaire ou assistant)
    this.abonnementTrajets = this.service.trajetsModifies$.subscribe(() => {
      if (this.premierChargementFait) {
        this.chargerTrajets();
      }
    });
  }
  
  ngOnDestroy(): void {
    this.abonnementUtilisateur?.unsubscribe();
    this.abonnementTrajets?.unsubscribe();
  }

  ngAfterViewInit(): void {
    this.initMap();
  }

  // ── Identification de l'utilisateur connecté ──

  private definirUtilisateur(id: number): void {
    if (this.premierChargementFait && id === this.utilisateurId) return;
    this.utilisateurId = id;
    this.premierChargementFait = true;
    console.log('[Carte] utilisateur connecté (trajets exclus) : id =', id);
    this.chargerTrajets();
  }

  private retrouverUtilisateurDepuisToken(): void {
    this.rechercheIdEnCours = true;
    const email = this.emailDepuisToken();
    if (!email) {
      this.terminerSansId();
      return;
    }

    this.service.user_dataill(email).subscribe({
      next: (u) => {
        this.rechercheIdEnCours = false;
        if (u?.id != null) {
          this.definirUtilisateur(Number(u.id));
        } else {
          this.terminerSansId();
        }
      },
      error: () => this.terminerSansId()
    });
  }

  private terminerSansId(): void {
    this.rechercheIdEnCours = false;
    if (!this.premierChargementFait) {
      this.premierChargementFait = true;
      console.warn("[Carte] utilisateur connecté introuvable : ses trajets ne peuvent pas être exclus.");
      this.chargerTrajets();
    }
  }

  // Lit l'email (champ "sub") dans le token JWT stocké après la connexion
  private emailDepuisToken(): string | null {
    try {
      const token = localStorage.getItem('token');
      if (!token) return null;
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return payload.sub ?? payload.email ?? null;
    } catch {
      return null;
    }
  }

  // ── Carte ──

  private initMap(): void {
    this.map = L.map(this.mapContainer.nativeElement).setView([36.8065, 10.1815], 7);

    L.tileLayer(
      `https://api.mapbox.com/styles/v1/mapbox/navigation-night-v1/tiles/{z}/{x}/{y}?access_token=${environment.mapboxToken}`,
      {
        attribution: '&copy; <a href="https://www.mapbox.com/">Mapbox</a> &copy; OpenStreetMap contributors',
        maxZoom: 19,
        tileSize: 512,
        zoomOffset: -1
      }
    ).addTo(this.map);

    if (!this.chargement) {
      this.afficherPins();
    }
  }

  chargerTrajets(): void {
    this.chargement = true;
    this.erreur = '';

    const filtres: FiltresTrajet = {
      dateMin: this.dateDebut ? `${this.dateDebut}T00:00:00` : null,
      dateMax: this.dateFin ? `${this.dateFin}T23:59:59` : null,
      heureMin: this.heureMin || null,
      heureMax: this.heureMax || null,
      noteMin: this.noteMin,
      prixMax: this.prixMax,
      placesMin: this.placesMin
    };

    // On passe l'id de l'utilisateur connecté pour que le backend exclue ses trajets
    this.service.filtrerTrajets(filtres, this.utilisateurId ?? undefined).subscribe({
      next: (data: any) => {
        this.trajets = Array.isArray(data) ? data : (data?.content ?? []);
        this.chargement = false;
        this.cdr.detectChanges();

        if (this.map) {
          this.afficherPins();
        }
      },
      error: (err: any) => {
        this.erreur = 'Impossible de charger les trajets.';
        this.chargement = false;
        this.cdr.detectChanges();
        console.error(err);
      }
    });
  }
  appliquerFiltres(): void {
    this.chargerTrajets();
  }
  // Clic sur une étoile (re-cliquer la même étoile annule le filtre)
  choisirNote(n: number): void {
    this.noteMin = this.noteMin === n ? null : n;
    this.chargerTrajets();
  }

  reinitialiserFiltres(): void {
    this.dateDebut = '';
    this.dateFin = '';
    this.heureMin = '';
    this.heureMax = '';
    this.noteMin = null;
    this.prixMax = null;
    this.placesMin = null;
    this.chargerTrajets();
  }

  // Affiche ★★★★☆ pour une note
  etoiles(note: number | null | undefined): string {
    const n = Math.round(note ?? 0);
    return '★'.repeat(n) + '☆'.repeat(5 - n);
  }

  // ── Filtre : trajets des AUTRES utilisateurs, non terminés ──
  get trajetsActifs(): any[] {
    return this.trajets.filter(t => this.estTrajetDUnAutre(t) && this.estNonTermine(t));
  }

  // Sécurité côté Angular : même si le backend renvoie un trajet de l'utilisateur connecté, on le retire
  private estTrajetDUnAutre(t: any): boolean {
    if (this.utilisateurId == null) return true;
    return Number(t.conducteurId) !== this.utilisateurId;
  }

  private estNonTermine(t: any): boolean {
    // Statuts backend exacts : DISPONIBLE, COMPLET, TERMINE, ANNULE
    const statutsExclus = ['TERMINE', 'ANNULE', 'COMPLET'];

    if (t.statut && statutsExclus.includes(String(t.statut).toUpperCase())) {
      return false;
    }

    if (t.dateDepart) {
      const estPasse = new Date(t.dateDepart).getTime() < Date.now();
      if (estPasse) return false;
    }

    return true;
  }

  // ── Liste de droite (une ligne par trajet actif) ──
  get lignesTrajets(): LigneTrajet[] {
    return this.trajetsActifs.map(t => ({
      id: t.id,
      villeDepart: t.villeDepart || t.adresseDepart || 'Départ inconnu',
      villeArrivee: t.villeArrivee || t.adresseArrivee || 'Arrivée inconnue',
      prix: t.prix ?? t.prixParPlace ?? null,
      dateDepart: t.dateDepart ?? null,
      note: t.noteMoyenneConducteur ?? 0,
      places: t.placesDisponibles ?? undefined
    }));
  }

  // ── Clic sur un trajet : ouvre la page de détails du trajet ──
  ouvrirDetailTrajet(id: number | null | undefined): void {
    if (id == null) return;
    this.service.showTrajetDetail(id);
  }

  // ── Formatage pour l'affichage ──
  formatHeure(dateStr: string | null): string {
    if (!dateStr) return '--:--';
    const d = new Date(dateStr);
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  formatDate(dateStr: string | null): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  }

  // ── Affiche uniquement les pins de départ des trajets actifs, coordonnées réelles ──
  private afficherPins(): void {
    this.markers.forEach(m => this.map.removeLayer(m));
    this.markers = [];

    const dejaVues = new Set<string>();
    const points: L.LatLngExpression[] = [];

    for (const t of this.trajetsActifs) {
      if (typeof t.latDepart !== 'number' || typeof t.lngDepart !== 'number') continue;

      const nomVille = (t.villeDepart || t.adresseDepart || 'Départ').trim();
      const cle = `${nomVille.toLowerCase()}|${t.latDepart.toFixed(3)}|${t.lngDepart.toFixed(3)}`;
      if (dejaVues.has(cle)) continue;
      dejaVues.add(cle);

      const marker = L.marker([t.latDepart, t.lngDepart], { icon: iconDepart })
        .addTo(this.map)
        .bindPopup(`📍 ${nomVille}`);

      this.markers.push(marker);
      points.push([t.latDepart, t.lngDepart]);
    }

    if (points.length > 0) {
      this.map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 10 });
    }

    this.cdr.detectChanges();
  }

  get aucunPin(): boolean {
    return this.markers.length === 0 && !this.chargement;
  }
}