import { Component, OnInit, ChangeDetectorRef, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { TrajetMapComponent } from '../trajet-map/trajet-map';

import { TrajetCreateRequest } from '../trajet-create-request';
import { Service, Vehicule } from '../service/service';
import { TrajetDetails } from '../trajet-information/trajet-information';

interface SuggestionRapide {
  departNom: string;
  departLat: number;
  departLng: number;
  arriveeNom: string;
  arriveeLat: number;
  arriveeLng: number;
}

@Component({
  selector: 'app-newtrajet',
  standalone: true,
  imports: [CommonModule, FormsModule, TrajetMapComponent, TrajetDetails],
  templateUrl: './newtrajet.html',
  styleUrl: './newtrajet.css',
})
export class Newtrajet implements OnInit {
  @Output() trajetCree = new EventEmitter<void>();
  @Output() annulerForm = new EventEmitter<void>();

  trajetEnCours: any = {
    villeDepart: '',
    latDepart: null,
    lngDepart: null,
    villeArrivee: '',
    latArrivee: null,
    lngArrivee: null,
    dateDepart: '',
    dateArrivee: '',
    prixParPlace: 0,
    placesDisponibles: 1,
    statut: 'DISPONIBLE',
    description: '',
    vehiculeId: null,
  };

  trajetError: string | null = null;
  trajetEnvoi = false;

  vehicules: Vehicule[] = [];
  conducteurId: number | null = null;
  modeSelectionCarte: 'depart' | 'arrivee' | null = null;
  etape: 'lieu' | 'details' = 'lieu';

  // 👇 Autocomplétion
  suggestionsDepart: any[] = [];
  suggestionsArrivee: any[] = [];
  private rechercheDepart$ = new Subject<string>();
  private rechercheArrivee$ = new Subject<string>();

  // 👇 Aperçu de l'itinéraire (rempli par app-trajet-map)
  distanceKm: number | null = null;
  dureeMin: number | null = null;

  // 👇 Suggestions rapides (villes tunisiennes fréquentes)
  suggestionsRapides: SuggestionRapide[] = [
    { departNom: 'Nabeul', departLat: 36.4561, departLng: 10.7376, arriveeNom: 'Tunis', arriveeLat: 36.8065, arriveeLng: 10.1815 },
    { departNom: 'Sousse', departLat: 35.8256, departLng: 10.6084, arriveeNom: 'Sfax', arriveeLat: 34.7406, arriveeLng: 10.7603 },
    { departNom: 'Tunis', departLat: 36.8065, departLng: 10.1815, arriveeNom: 'Bizerte', arriveeLat: 37.2744, arriveeLng: 9.8739 },
    { departNom: 'Gabès', departLat: 33.8815, departLng: 10.0982, arriveeNom: 'Djerba', arriveeLat: 33.8076, arriveeLng: 10.8451 },
  ];

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef
  ) {}

  // 🙋 / ↩️ Message affiché quand le formulaire est prérempli
  notePrefill = '';

  ngOnInit(): void {
    const prefill = this.service.prefillTrajet;
    if (prefill) {
      this.service.prefillTrajet = null;
      Object.assign(this.trajetEnCours, {
        villeDepart: prefill.villeDepart,
        latDepart: prefill.latDepart ?? null,
        lngDepart: prefill.lngDepart ?? null,
        villeArrivee: prefill.villeArrivee,
        latArrivee: prefill.latArrivee ?? null,
        lngArrivee: prefill.lngArrivee ?? null,
      });
      this.notePrefill = prefill.note ?? '';
      // Sans coordonnées (demande d'un passager), on propose tout de suite les villes correspondantes
      setTimeout(() => {
        if (!prefill.latDepart) this.rechercheDepart$.next(prefill.villeDepart);
        if (!prefill.latArrivee) this.rechercheArrivee$.next(prefill.villeArrivee);
      }, 0);
    }

    const email = localStorage.getItem('email');
    if (email) {
      this.service.user_dataill(email).subscribe({
        next: (userData: any) => {
          this.conducteurId = userData.id;
          if (userData.id) {
            this.chargerVehicules(userData.id);
          }
          this.cdr.detectChanges();
        },
      });
    }

    // Stream pour le champ départ
    this.rechercheDepart$.pipe(
      debounceTime(350),
      distinctUntilChanged(),
      switchMap(query => this.service.geocoderVille(query))
    ).subscribe(features => {
      this.suggestionsDepart = features;
      this.cdr.detectChanges();
    });

    // Stream pour le champ arrivée
    this.rechercheArrivee$.pipe(
      debounceTime(350),
      distinctUntilChanged(),
      switchMap(query => this.service.geocoderVille(query))
    ).subscribe(features => {
      this.suggestionsArrivee = features;
      this.cdr.detectChanges();
    });
  }

  chargerVehicules(utilisateurId: number): void {
    this.service.getVehiculesByUtilisateur(utilisateurId).subscribe({
      next: (data) => {
        this.vehicules = data;
        if (this.vehicules.length > 0) {
          this.trajetEnCours.vehiculeId = this.vehicules[0].id;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.vehicules = [];
        this.cdr.detectChanges();
      },
    });
  }

  // 👇 Appelé à chaque frappe dans le champ villeDepart
  onDepartInput(value: string): void {
    this.trajetEnCours.latDepart = null; // reset tant que pas sélectionné
    this.trajetEnCours.lngDepart = null;
    this.rechercheDepart$.next(value);
  }

  onArriveeInput(value: string): void {
    this.trajetEnCours.latArrivee = null;
    this.trajetEnCours.lngArrivee = null;
    this.rechercheArrivee$.next(value);
  }

  // 👇 Appelé au clic sur une suggestion
  choisirDepart(feature: any): void {
    this.trajetEnCours.villeDepart = feature.place_name;
    this.trajetEnCours.lngDepart = feature.center[0]; // Mapbox = [lng, lat]
    this.trajetEnCours.latDepart = feature.center[1];
    this.suggestionsDepart = [];
    this.apresSelectionPoint('depart');
  }

  choisirArrivee(feature: any): void {
    this.trajetEnCours.villeArrivee = feature.place_name;
    this.trajetEnCours.lngArrivee = feature.center[0];
    this.trajetEnCours.latArrivee = feature.center[1];
    this.suggestionsArrivee = [];
    this.apresSelectionPoint('arrivee');
  }

  validerTrajet(): void {
    if (!this.conducteurId) {
      this.trajetError = 'Impossible de récupérer votre identifiant.';
      return;
    }

    if (!this.trajetEnCours.latDepart || !this.trajetEnCours.latArrivee) {
      this.trajetError = 'Merci de sélectionner une ville de départ et d\'arrivée dans la liste de suggestions.';
      return;
    }

    this.trajetEnvoi = true;
    this.trajetError = null;

    const payload: TrajetCreateRequest = {
      villeDepart: this.trajetEnCours.villeDepart,
      latDepart: this.trajetEnCours.latDepart,
      lngDepart: this.trajetEnCours.lngDepart,
      villeArrivee: this.trajetEnCours.villeArrivee,
      latArrivee: this.trajetEnCours.latArrivee,
      lngArrivee: this.trajetEnCours.lngArrivee,
      dateDepart: this.trajetEnCours.dateDepart,
      dateArrivee: this.trajetEnCours.dateArrivee,
      prixParPlace: this.trajetEnCours.prixParPlace,
      placesDisponibles: this.trajetEnCours.placesDisponibles,
      statut: this.trajetEnCours.statut,
      description: this.trajetEnCours.description,
      conducteurId: this.conducteurId,
      vehiculeId: this.trajetEnCours.vehiculeId,
    };

    this.service.creerTrajet(payload).subscribe({
      next: () => {
        this.trajetEnvoi = false;
        this.trajetCree.emit();
      },
      error: (err) => {
        this.trajetEnvoi = false;
        this.trajetError = err.error?.message || "Erreur lors de l'ajout.";
        this.cdr.detectChanges();
      },
    });
  }

  activerSelectionDepart(): void {
    this.modeSelectionCarte = 'depart';
  }

  activerSelectionArrivee(): void {
    this.modeSelectionCarte = 'arrivee';
  }

  onLieuCliqueSurCarte(coords: { lat: number; lng: number }): void {
    this.service.reverseGeocoder(coords.lat, coords.lng).subscribe({
      next: (nomLieu: string) => {
        if (this.modeSelectionCarte === 'depart') {
          this.trajetEnCours.villeDepart = nomLieu;
          this.trajetEnCours.latDepart = coords.lat;
          this.trajetEnCours.lngDepart = coords.lng;
          this.apresSelectionPoint('depart');
        } else if (this.modeSelectionCarte === 'arrivee') {
          this.trajetEnCours.villeArrivee = nomLieu;
          this.trajetEnCours.latArrivee = coords.lat;
          this.trajetEnCours.lngArrivee = coords.lng;
          this.apresSelectionPoint('arrivee');
        }
        this.cdr.detectChanges();
      }
    });
  }

  // 👇 Bascule automatiquement le mode de sélection sur le point manquant
  private apresSelectionPoint(pointRempli: 'depart' | 'arrivee'): void {
    const departOk = !!this.trajetEnCours.latDepart;
    const arriveeOk = !!this.trajetEnCours.latArrivee;

    if (pointRempli === 'depart' && !arriveeOk) {
      this.modeSelectionCarte = 'arrivee';
    } else if (pointRempli === 'arrivee' && !departOk) {
      this.modeSelectionCarte = 'depart';
    } else {
      this.modeSelectionCarte = null;
    }
  }

  // 👇 Reçoit distance/durée calculées par app-trajet-map
  onItineraireInfo(info: { distance: number; duree: number } | null): void {
    this.distanceKm = info ? info.distance : null;
    this.dureeMin = info ? info.duree : null;
  }

  // 👇 Remplit départ + arrivée à partir d'une suggestion rapide
  appliquerSuggestion(s: SuggestionRapide): void {
    this.trajetEnCours.villeDepart = s.departNom;
    this.trajetEnCours.latDepart = s.departLat;
    this.trajetEnCours.lngDepart = s.departLng;

    this.trajetEnCours.villeArrivee = s.arriveeNom;
    this.trajetEnCours.latArrivee = s.arriveeLat;
    this.trajetEnCours.lngArrivee = s.arriveeLng;

    this.suggestionsDepart = [];
    this.suggestionsArrivee = [];
    this.modeSelectionCarte = null;
    this.trajetError = null;
  }

  // 👇 Réinitialise entièrement l'étape "lieu"
  reinitialiser(): void {
    this.trajetEnCours.villeDepart = '';
    this.trajetEnCours.latDepart = null;
    this.trajetEnCours.lngDepart = null;
    this.trajetEnCours.villeArrivee = '';
    this.trajetEnCours.latArrivee = null;
    this.trajetEnCours.lngArrivee = null;

    this.suggestionsDepart = [];
    this.suggestionsArrivee = [];
    this.modeSelectionCarte = null;
    this.distanceKm = null;
    this.dureeMin = null;
    this.trajetError = null;
  }

  passerAuxDetails(): void {
    if (this.trajetEnCours.latDepart && this.trajetEnCours.latArrivee) {
      this.etape = 'details';
    }
  }

  // 👇 Retour à l'étape "lieu" depuis TrajetDetailsComponent
  revenirAuLieu(): void {
    this.etape = 'lieu';
  }

  // 👇 Appelé quand TrajetDetailsComponent a créé le trajet avec succès
  onTrajetCreeParDetails(): void {
    this.trajetCree.emit();
  }

  annuler(): void {
    this.annulerForm.emit();
  }
}