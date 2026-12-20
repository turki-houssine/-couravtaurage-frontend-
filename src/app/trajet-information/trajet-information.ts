import { Component, Input, Output, EventEmitter, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { TrajetCreateRequest } from '../trajet-create-request';
import { Service, Vehicule } from '../service/service';
import { StatutTrajet } from '../statut-trajet';

@Component({
  selector: 'app-trajet-details',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './trajet-information.html',
  styleUrl: './trajet-information.css',
})
export class TrajetDetails {
  @Input() villeDepart!: string;
  @Input() latDepart!: number;
  @Input() lngDepart!: number;
  @Input() villeArrivee!: string;
  @Input() latArrivee!: number;
  @Input() lngArrivee!: number;

  // 👇 AJOUTÉ — pour l'aperçu distance / durée dans la carte récap
  @Input() distanceKm: number | null = null;
  @Input() dureeMin: number | null = null;

  @Input() vehicules: Vehicule[] = [];
  @Input() conducteurId: number | null = null;

  @Output() trajetCree = new EventEmitter<void>();
  @Output() retourEtapeLieu = new EventEmitter<void>();

  vehiculeId: number | null = null;
  dateDepart: string = '';
  dateArrivee: string = '';
  prixParPlace: number = 0;
  placesDisponibles: number = 1;
  statut: StatutTrajet = StatutTrajet.DISPONIBLE;
  description: string = '';

  // 📍 Rendez-vous, 🛣️ péage, 🎓 étudiants
  lieuRendezVous = '';
  latRendezVous: number | null = null;
  lngRendezVous: number | null = null;
  positionEnCours = false;
  erreurPosition = '';
  peageParPassager: number | null = null;
  etudiant = false;

  // 🧳 Confort
  bagage: 'PETIT' | 'MOYEN' | 'GRAND' | '' = 'MOYEN';
  climatisation = false;
  musique = false;
  animaux = false;

  // 📍 Arrêts intermédiaires
  arrets: string[] = [];
  nouvelArret = '';

  ajouterArret(): void {
    const a = this.nouvelArret.trim();
    if (a && this.arrets.length < 8 && !this.arrets.includes(a)) this.arrets.push(a);
    this.nouvelArret = '';
  }

  retirerArret(i: number): void {
    this.arrets.splice(i, 1);
  }

  // 🎉 Événement
  evenements: any[] = [];
  evenementId: number | null = null;

  utiliserMaPosition(): void {
    if (!('geolocation' in navigator)) {
      this.erreurPosition = "Votre navigateur ne permet pas d'obtenir la position.";
      return;
    }
    this.positionEnCours = true;
    this.erreurPosition = '';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.latRendezVous = pos.coords.latitude;
        this.lngRendezVous = pos.coords.longitude;
        this.positionEnCours = false;
        this.cdr.detectChanges();
      },
      () => {
        this.positionEnCours = false;
        this.erreurPosition = 'Position refusée ou introuvable. Vous pouvez simplement écrire le lieu.';
        this.cdr.detectChanges();
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  // 👩 Réservé aux femmes
  femmesUniquement = false;

  // 🔁 Trajet régulier
  regulier = false;
  repetitionSemaines = 4;
  readonly joursSemaine = [
    { n: 1, label: 'Lun' }, { n: 2, label: 'Mar' }, { n: 3, label: 'Mer' }, { n: 4, label: 'Jeu' },
    { n: 5, label: 'Ven' }, { n: 6, label: 'Sam' }, { n: 7, label: 'Dim' },
  ];
  joursChoisis = new Set<number>();

  basculerJour(n: number): void {
    this.joursChoisis.has(n) ? this.joursChoisis.delete(n) : this.joursChoisis.add(n);
  }

  // 💡 Prix conseillé : ~0,075 DT par km et par place (proche du prix d'un louage), arrondi à 0,5 DT
  get prixConseille(): number | null {
    if (!this.distanceKm || this.distanceKm <= 0) return null;
    return Math.max(1, Math.round(this.distanceKm * 0.075 * 2) / 2);
  }

  utiliserPrixConseille(): void {
    if (this.prixConseille) this.prixParPlace = this.prixConseille;
  }

  trajetError: string | null = null;
  trajetEnvoi = false;

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.service.getEvenements().subscribe({ next: (e) => (this.evenements = e ?? []), error: () => {} });
    if (this.vehicules.length > 0) {
      this.vehiculeId = this.vehicules[0].id;
    }
  }

  retour(): void {
    this.retourEtapeLieu.emit();
  }

  // 👇 AJOUTÉ — formate les minutes en "0h41" pour la carte récap
  formatDuree(minutes: number | null): string {
    if (!minutes) return '—';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}h${m.toString().padStart(2, '0')}`;
  }

  validerTrajet(): void {
    if (!this.conducteurId) {
      this.trajetError = 'Impossible de récupérer votre identifiant.';
      return;
    }

    if (!this.vehiculeId) {
      this.trajetError = 'Merci de sélectionner un véhicule.';
      return;
    }

    // 👇 validation des dates
    if (!this.dateDepart || !this.dateArrivee) {
      this.trajetError = 'Merci de préciser la date/heure de départ et d\'arrivée.';
      return;
    }

    const depart = new Date(this.dateDepart);
    const arrivee = new Date(this.dateArrivee);

    if (arrivee <= depart) {
      this.trajetError = "La date/heure d'arrivée doit être après la date/heure de départ.";
      return;
    }

    if (depart < new Date()) {
      this.trajetError = "La date de départ ne peut pas être dans le passé.";
      return;
    }

    this.trajetEnvoi = true;
    this.trajetError = null;

    const payload: TrajetCreateRequest = {
      villeDepart: this.villeDepart,
      latDepart: this.latDepart,
      lngDepart: this.lngDepart,
      villeArrivee: this.villeArrivee,
      latArrivee: this.latArrivee,
      lngArrivee: this.lngArrivee,
      dateDepart: this.dateDepart,
      dateArrivee: this.dateArrivee,
      prixParPlace: this.prixParPlace,
      placesDisponibles: this.placesDisponibles,
      statut: this.statut,
      description: this.description,
      conducteurId: this.conducteurId,
      vehiculeId: this.vehiculeId,
      femmesUniquement: this.femmesUniquement,
      lieuRendezVous: this.lieuRendezVous.trim() || undefined,
      latRendezVous: this.latRendezVous ?? undefined,
      lngRendezVous: this.lngRendezVous ?? undefined,
      peageParPassager: this.peageParPassager && this.peageParPassager > 0 ? this.peageParPassager : undefined,
      etudiant: this.etudiant,
      bagage: this.bagage || undefined,
      climatisation: this.climatisation,
      musique: this.musique,
      animaux: this.animaux,
      arrets: this.arrets.length ? this.arrets : undefined,
      evenementId: this.evenementId ?? undefined,
      repetitionJours: this.regulier ? [...this.joursChoisis].sort() : undefined,
      repetitionSemaines: this.regulier && this.joursChoisis.size ? this.repetitionSemaines : undefined,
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

  onDateDepartChange(): void {
    if (this.dateDepart && !this.dateArrivee) {
      const depart = new Date(this.dateDepart);
      depart.setHours(depart.getHours() + 2);
      // Format compatible datetime-local : "YYYY-MM-DDTHH:mm"
      this.dateArrivee = depart.toISOString().slice(0, 16);
    }
  }
}