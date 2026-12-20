import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Service } from '../service/service';
import { Router } from '@angular/router';
import { TraduirePipe } from '../langue/traduire.pipe';
import { RechercheRecente, enregistrerRecherche, lireRecherchesRecentes } from '../recherches-recentes';
import { regrouperSeries } from '../trajet-recherche/trajet-recherche';
interface TrajetCard {
  id: number;
  villeDepart: string;
  villeArrivee: string;
  dateDepart: string;
  prix: number;
  placesDisponibles: number;
  conducteurNom: string;
  conducteurPrenom: string;
  conducteurPhotoUrl?: string;
  noteMoyenneConducteur: number;
  nombreAvisConducteur: number;
}

@Component({
  selector: 'app-accueil',
  standalone: true,
  imports: [CommonModule, FormsModule, TraduirePipe],
  templateUrl: './accueil.html',
  styleUrls: ['./accueil.css']
})
export class Accueil implements OnInit {
  texteDepart = '';
  texteArrivee = '';
  trajets: TrajetCard[] = [];
  chargement = true;

  constructor(private service: Service, private cdr: ChangeDetectorRef,private router: Router) {}

  ngOnInit(): void {
    this.chargerProchainsTrajets();
  }
  chargerProchainsTrajets(): void {
    this.chargement = true;
    this.service.getAllTrajets().subscribe({
      next: (data: any) => {
        const liste = Array.isArray(data) ? data : (data?.content ?? []);
        const maintenant = Date.now();
  
        this.trajets = regrouperSeries(
          liste
            .filter((t: any) => new Date(t.dateDepart).getTime() > maintenant)
            .sort((a: any, b: any) =>
              new Date(a.dateDepart).getTime() - new Date(b.dateDepart).getTime())
        ).slice(0, 6);
  
        this.chargement = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.chargement = false;
        this.cdr.detectChanges();
      }
    });
  }
  // 🕘 Recherches récentes
  recherchesRecentes: RechercheRecente[] = lireRecherchesRecentes();

  onRechercher(): void {
    if (!this.texteDepart.trim() || !this.texteArrivee.trim()) return;
    enregistrerRecherche(this.texteDepart, this.texteArrivee);
    this.service.lancerRechercheDepuisAccueil(this.texteDepart, this.texteArrivee, false);
  }

  relancer(r: RechercheRecente): void {
    this.texteDepart = r.depart;
    this.texteArrivee = r.arrivee;
    this.onRechercher();
  }

 

  voirTousLesTrajets(): void {
    this.service.setActiveView('search');
  }

  initiales(t: TrajetCard): string {
    return (t.conducteurPrenom?.[0] ?? '') + (t.conducteurNom?.[0] ?? '');
  }

  photoUrl(t: TrajetCard): string {
    return this.service.getPhotoUrl(t.conducteurPhotoUrl);
  }

  formatDate(dateStr: string): { jour: string; heure: string } {
    const d = new Date(dateStr);
    const jour = d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase();
    const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return { jour, heure };
  }
  voirDetail(trajetId: number): void {
    this.service.setActiveView('search');
  }
}