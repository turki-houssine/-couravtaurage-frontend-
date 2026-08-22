import { Component, Input, Output, EventEmitter, AfterViewInit, OnDestroy, OnChanges, SimpleChanges, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';
import { environment } from '../../environments/environment';

const iconDefault = L.icon({
  iconRetinaUrl: 'leaflet/marker-icon-2x.png',
  iconUrl: 'leaflet/marker-icon.png',
  shadowUrl: 'leaflet/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
  shadowSize: [41, 41]
});
L.Marker.prototype.options.icon = iconDefault;

interface MapStyleOption {
  id: string;
  label: string;
}

@Component({
  selector: 'app-trajet-map',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="map-wrapper">
      <div class="map-style-toggle">
        <button
          type="button"
          *ngFor="let style of styleOptions"
          [class.active]="selectedStyle === style.id"
          (click)="selectStyle(style.id)"
        >
          {{ style.label }}
        </button>
      </div>

      <div #mapContainer class="map-container"></div>
    </div>
  `,
  styles: [`
    .map-wrapper { position: relative; }
    .map-style-toggle { display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
    .map-style-toggle button {
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: #101720;
      color: #f3f6f9;
      padding: 9px 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .map-style-toggle button:hover { border-color: rgba(255, 255, 255, 0.2); }
    .map-style-toggle button.active {
      background: #2dd4bf;
      border-color: #2dd4bf;
      color: #04241f;
    }
    .map-container { height: 400px; width: 100%; border-radius: 12px; overflow: hidden; }
  `]
})
export class TrajetMapComponent implements AfterViewInit, OnDestroy, OnChanges {

  @Input() latDepart!: number;
  @Input() lngDepart!: number;
  @Input() latArrivee!: number;
  @Input() lngArrivee!: number;
  @Input() modeSelection: 'depart' | 'arrivee' | null = null;
  @Output() itineraireInfo = new EventEmitter<{ distance: number; duree: number } | null>();
  @Output() lieuClique = new EventEmitter<{ lat: number; lng: number }>();
  // 👇 NOUVEAU : remonte distance (km) / durée (min) au parent, ou null si indisponible

  @ViewChild('mapContainer', { static: true }) mapContainer!: ElementRef;

  private map!: L.Map;
  private tileLayer!: L.TileLayer;
  private markerDepart!: L.Marker;
  private markerArrivee!: L.Marker;
  private polylineItineraire!: L.Polyline;
  private popupInfo!: L.Popup;

  private mapPrete = false; // 👈 pour savoir si initMap() est déjà passé

  selectedStyle = 'outdoors-v12';

  styleOptions: MapStyleOption[] = [
    { id: 'navigation-night-v1', label: 'Navigation (nuit)' },
    { id: 'outdoors-v12', label: 'Relief' },
    { id: 'satellite-streets-v12', label: 'Satellite' },
  ];

  ngAfterViewInit(): void {
    this.initMap();
    this.mapPrete = true;
    this.tracerItineraire();
  }

  // 👇 réagit à chaque changement des coordonnées reçues du parent
  ngOnChanges(changes: SimpleChanges): void {
    if (!this.mapPrete) return; // la carte n'existe pas encore, initMap() s'en chargera

    const coordsOntChange =
      changes['latDepart'] || changes['lngDepart'] ||
      changes['latArrivee'] || changes['lngArrivee'];

    if (coordsOntChange) {
      this.mettreAJourMarqueurs();
      this.tracerItineraire();
    }
  }

  private initMap(): void {
    // 👇 Centre par défaut si un des deux points manque encore (ex: Tunis)
    const centreParDefaut: [number, number] = [36.8065, 10.1815];

    const centreDepart: [number, number] = (this.latDepart != null && this.lngDepart != null)
      ? [this.latDepart, this.lngDepart]
      : centreParDefaut;

    this.map = L.map(this.mapContainer.nativeElement).setView(centreDepart, 7);

    this.tileLayer = L.tileLayer(this.getTileUrl(), {
      attribution: '&copy; <a href="https://www.mapbox.com/">Mapbox</a> &copy; OpenStreetMap contributors',
      maxZoom: 19,
      tileSize: 512,
      zoomOffset: -1
    }).addTo(this.map);

    // 👇 Marqueur départ seulement si connu
    if (this.latDepart != null && this.lngDepart != null) {
      this.markerDepart = L.marker([this.latDepart, this.lngDepart]).addTo(this.map).bindPopup('📍 Départ');
    }

    // 👇 Marqueur arrivée seulement si connu
    if (this.latArrivee != null && this.lngArrivee != null) {
      this.markerArrivee = L.marker([this.latArrivee, this.lngArrivee]).addTo(this.map).bindPopup('🏁 Arrivée');
    }

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      if (this.modeSelection) {
        this.lieuClique.emit({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    });
  }

  private getTileUrl(): string {
    return `https://api.mapbox.com/styles/v1/mapbox/${this.selectedStyle}/tiles/{z}/{x}/{y}?access_token=${environment.mapboxToken}`;
  }

  selectStyle(id: string): void {
    if (this.selectedStyle === id) return;
    this.selectedStyle = id;
    this.onStyleChange();
  }

  onStyleChange(): void {
    if (!this.map || !this.tileLayer) return;
    this.map.removeLayer(this.tileLayer);
    this.tileLayer = L.tileLayer(this.getTileUrl(), {
      attribution: '&copy; <a href="https://www.mapbox.com/">Mapbox</a> &copy; OpenStreetMap contributors',
      maxZoom: 19,
      tileSize: 512,
      zoomOffset: -1
    }).addTo(this.map);
  }

  private async tracerItineraire(): Promise<void> {
    if (this.latDepart == null || this.lngDepart == null || this.latArrivee == null || this.lngArrivee == null) {
      this.itineraireInfo.emit(null);
      return;
    }

    // 👇 nettoie l'ancien tracé et l'ancien popup avant d'en dessiner un nouveau
    if (this.polylineItineraire) {
      this.map.removeLayer(this.polylineItineraire);
    }
    if (this.popupInfo) {
      this.map.closePopup(this.popupInfo);
    }

    const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${this.lngDepart},${this.latDepart};${this.lngArrivee},${this.latArrivee}?geometries=geojson&access_token=${environment.mapboxToken}`;

    try {
      const res = await fetch(url);
      const data = await res.json();

      if (data.routes && data.routes.length > 0) {
        const route = data.routes[0];
        const coords = route.geometry.coordinates.map(
          (c: number[]) => [c[1], c[0]] as [number, number]
        );

        this.polylineItineraire = L.polyline(coords, { color: '#2dd4bf', weight: 5 }).addTo(this.map);
        this.map.fitBounds(this.polylineItineraire.getBounds(), { padding: [30, 30] });

        const distanceKm = Number((route.distance / 1000).toFixed(1));
        const dureeMin = Math.round(route.duration / 60);

        this.popupInfo = L.popup()
          .setLatLng(coords[Math.floor(coords.length / 2)])
          .setContent(`📏 ${distanceKm} km — ⏱️ ${dureeMin} min`)
          .openOn(this.map);

        this.itineraireInfo.emit({ distance: distanceKm, duree: dureeMin });
      } else {
        this.itineraireInfo.emit(null);
      }
    } catch (err) {
      console.error('Erreur Mapbox Directions:', err);
      this.itineraireInfo.emit(null);
    }
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  private mettreAJourMarqueurs(): void {
    // Départ
    if (this.latDepart != null && this.lngDepart != null) {
      if (this.markerDepart) {
        this.markerDepart.setLatLng([this.latDepart, this.lngDepart]);
      } else {
        this.markerDepart = L.marker([this.latDepart, this.lngDepart]).addTo(this.map).bindPopup('📍 Départ');
      }
    }

    // Arrivée
    if (this.latArrivee != null && this.lngArrivee != null) {
      if (this.markerArrivee) {
        this.markerArrivee.setLatLng([this.latArrivee, this.lngArrivee]);
      } else {
        this.markerArrivee = L.marker([this.latArrivee, this.lngArrivee]).addTo(this.map).bindPopup('🏁 Arrivée');
      }
    }

    // 👇 Recentre la carte sur le(s) point(s) disponible(s)
    if (this.latDepart != null && this.lngDepart != null && this.latArrivee != null && this.lngArrivee != null) {
      // les deux points existent -> tracerItineraire() s'occupera du fitBounds
    } else if (this.latDepart != null && this.lngDepart != null) {
      this.map.setView([this.latDepart, this.lngDepart], 12);
    } else if (this.latArrivee != null && this.lngArrivee != null) {
      this.map.setView([this.latArrivee, this.lngArrivee], 12);
    }
  }
}