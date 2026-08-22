import { Component, OnInit, AfterViewInit, ChangeDetectorRef, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as L from 'leaflet';
import { Service } from '../service/service';
import { environment } from '../../environments/environment';
import { LigneTrajet } from '../ligne-trajet';

const iconDepart = L.icon({
  iconRetinaUrl: 'leaflet/marker-icon-2x.png',
  iconUrl: 'leaflet/marker-icon.png',
  shadowUrl: 'leaflet/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

// 👇 interface interne au composant, pas dans service.ts


@Component({
  selector: 'app-carte-interactive',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './carte-interactive.html',
  styleUrls: ['./carte-interactive.css']
})
export class CarteInteractiveComponent implements OnInit, AfterViewInit {

  @ViewChild('mapContainer', { static: true }) mapContainer!: ElementRef;

  trajets: any[] = [];
  chargement = true;
  erreur = '';

  private map!: L.Map;
  private markers: L.Marker[] = [];

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.chargerTrajets();
  }

  ngAfterViewInit(): void {
    this.initMap();
  }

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
    this.service.getAllTrajets().subscribe({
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

  // ── Filtre : uniquement les trajets non terminés ──
  get trajetsActifs(): any[] {
    return this.trajets.filter(t => this.estNonTermine(t));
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
      dateDepart: t.dateDepart ?? null
    }));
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