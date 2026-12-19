import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BaseChartDirective } from 'ng2-charts';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import { Service } from '../service/service';

// 👇 Enregistre les échelles ("category", "linear"), les types (line, bar), etc.
Chart.register(...registerables);

@Component({
  selector: 'app-statistiques',
  standalone: true,
  imports: [CommonModule, BaseChartDirective],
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

  constructor(private service: Service, private cdr: ChangeDetectorRef) {}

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