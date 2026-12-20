import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import { Service } from '../service/service';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';

// 👇 Enregistre les échelles ("category", "linear"), les types (line, bar), etc.
Chart.register(...registerables);

@Component({
  selector: 'app-statistiques',
  standalone: true,
  imports: [CommonModule, FormsModule, BaseChartDirective],
  templateUrl: './statistiques.html',
  styleUrl: './statistiques.css',
})
export class StatistiquesComponent implements OnInit {
  loading = true;
  erreur: string | null = null;

  totalUtilisateurs = 0;
  totalTrajets = 0;
  trajetsTermines = 0;
  pagePlusUtilisee = '—';
  inscrits7Jours = 0;
  reservationsConfirmees = 0;
  signalementsEnAttente = 0;
  courbeInscriptions: ChartConfiguration<'line'>['data'] = { labels: [], datasets: [] };
  courbeReservations: ChartConfiguration<'line'>['data'] = { labels: [], datasets: [] };

  // 🎉 Événements
  evenements: any[] = [];
  nouvelEvenement = { nom: '', ville: '', date: '', emoji: '🎉' };
  erreurEvenement = '';

  chargerEvenements(): void {
    this.service.getEvenements().subscribe({
      next: (e) => {
        this.evenements = e ?? [];
        this.cdr.detectChanges();
      },
    });
  }

  ajouterEvenement(): void {
    const e = this.nouvelEvenement;
    if (!e.nom.trim() || !e.ville.trim() || !e.date) {
      this.erreurEvenement = 'Nom, ville et date sont obligatoires.';
      return;
    }
    this.erreurEvenement = '';
    this.service.creerEvenement(e).subscribe({
      next: () => {
        this.nouvelEvenement = { nom: '', ville: '', date: '', emoji: '🎉' };
        this.chargerEvenements();
      },
      error: (err) => {
        this.erreurEvenement = err?.error?.message ?? "Impossible d'ajouter l'événement.";
        this.cdr.detectChanges();
      },
    });
  }

  supprimerEvenement(id: number): void {
    if (!window.confirm('Supprimer cet événement ?')) return;
    this.service.supprimerEvenement(id).subscribe({ next: () => this.chargerEvenements() });
  }

  // 🚩 Modération
  signalements: any[] = [];
  filtreSignalements: 'EN_ATTENTE' | 'TOUS' = 'EN_ATTENTE';

  get signalementsAffiches(): any[] {
    return this.filtreSignalements === 'TOUS' ? this.signalements : this.signalements.filter((s) => s.statut === 'EN_ATTENTE');
  }

  private entetes(): { headers: HttpHeaders } {
    const token = localStorage.getItem('token');
    return { headers: new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  chargerSignalements(): void {
    this.http.get<any[]>(`${environment.apiUrl}/api/signalements/admin`, this.entetes()).subscribe({
      next: (l) => {
        this.signalements = l ?? [];
        this.signalementsEnAttente = this.signalements.filter((s) => s.statut === 'EN_ATTENTE').length;
        this.cdr.detectChanges();
      },
      error: () => {},
    });
  }

  traiterSignalement(s: any, statut: 'TRAITE' | 'REJETE'): void {
    const note = window.prompt(
      statut === 'TRAITE' ? 'Action menée (facultatif) : avertissement, compte supprimé…' : 'Raison du rejet (facultatif) :'
    );
    if (note === null) return;
    this.http
      .put<any>(`${environment.apiUrl}/api/signalements/admin/${s.id}`, { statut, noteAdmin: note }, this.entetes())
      .subscribe({ next: () => this.chargerSignalements() });
  }

  courbeVisites: ChartConfiguration<'line'>['data'] = { labels: [], datasets: [] };
  barresPages: ChartConfiguration<'bar'>['data'] = { labels: [], datasets: [] };
  courbeTrajets: ChartConfiguration<'line'>['data'] = { labels: [], datasets: [] };

  optionsLigne: ChartConfiguration<'line'>['options'] = this.options();
  optionsBarres: ChartConfiguration<'bar'>['options'] = this.options();

  // Libellés lisibles pour les pages (valeurs de activeView)
  private readonly libelles: Record<string, string> = {
    accueil: 'Accueil',
    search: 'Recherche',
    profile: 'Profil',
    panier: 'Panier',
    paiement: 'Paiement',
    detail: 'Détail trajet',
    trips: 'Mes trajets',
    messanger: 'Messages',
    notifications: 'Notifications',
    admin: 'Admin',
    frends: 'Amis',
    reservations: 'Réservations',
    carte: 'Carte',
    donnees: 'Données',
    contact: 'Contact',
    cookies: 'Cookies',
    cgu: 'CGU',
    premium: 'Premium',
    assistant: 'Assistant IA',
    statistiques: 'Statistiques',
  };

  constructor(private service: Service, private cdr: ChangeDetectorRef, private http: HttpClient) {}

  ngOnInit(): void {
    this.service.getStatsAdmin().subscribe({
      next: (s) => {
        const pages: any[] = s.pagesPlusVisitees ?? [];

        this.totalUtilisateurs = s.totalUtilisateurs ?? 0;
        this.totalTrajets = s.totalTrajets ?? 0;
        this.trajetsTermines = s.trajetsTermines ?? 0;
        this.pagePlusUtilisee = pages.length ? this.libelle(pages[0].page) : '—';

        this.courbeVisites = this.ligne(s.visitesParJour ?? [], 'Visites', '#2dd4a0');
        this.courbeTrajets = this.ligne(s.trajetsParJour ?? [], 'Trajets', '#4dabf7');
        this.courbeInscriptions = this.ligne(s.inscriptionsParJour ?? [], 'Inscriptions', '#a855f7');
        this.courbeReservations = this.ligne(s.reservationsParJour ?? [], 'Réservations', '#f59e0b');
        this.inscrits7Jours = s.inscrits7Jours ?? 0;
        this.reservationsConfirmees = s.reservationsConfirmees ?? 0;
        this.signalementsEnAttente = s.signalementsEnAttente ?? 0;
        this.chargerSignalements();
        this.chargerEvenements();
        this.barresPages = {
          labels: pages.map((p: any) => this.libelle(p.page)),
          datasets: [{
            data: pages.map((p: any) => p.nombre),
            label: 'Visites',
            backgroundColor: 'rgba(45, 212, 160, 0.6)',
            borderRadius: 8,
          }],
        };

        // Décalé d'un tick : évite NG0100 (ExpressionChangedAfterItHasBeenChecked)
        setTimeout(() => {
          this.loading = false;
          this.cdr.detectChanges();
        });
      },
      error: (err) => {
        this.erreur = err.status === 403
          ? 'Accès réservé aux administrateurs.'
          : 'Impossible de charger les statistiques.';
        setTimeout(() => {
          this.loading = false;
          this.cdr.detectChanges();
        });
      },
    });
  }

  private libelle(page: string): string {
    return this.libelles[page] ?? page;
  }

  private ligne(data: any[], label: string, couleur: string): ChartConfiguration<'line'>['data'] {
    return {
      labels: data.map(d => d.jour),
      datasets: [{
        data: data.map(d => d.nombre),
        label,
        borderColor: couleur,
        backgroundColor: couleur + '33',
        fill: true,
        tension: 0.35,
        pointRadius: 3,
      }],
    };
  }

  private options(): any {
    return {
      responsive: true,
      plugins: { legend: { labels: { color: '#e5e9f0' } } },
      scales: {
        x: { ticks: { color: '#9ca3af' }, grid: { color: 'rgba(255,255,255,0.06)' } },
        y: {
          ticks: { color: '#9ca3af', precision: 0 },
          grid: { color: 'rgba(255,255,255,0.06)' },
          beginAtZero: true,
        },
      },
    };
  }
}