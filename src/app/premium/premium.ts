import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Service } from '../service/service';
import { AssistantBoostInfos } from '../assistant-boost-infos';

@Component({
  selector: 'app-premium',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './premium.html',
  styleUrls: ['./premium.css']
})
export class PremiumComponent implements OnInit, OnDestroy {

  infos: AssistantBoostInfos | null = null;
  chargement = true;
  erreur: string | null = null;

  achatEnCours = false;
  achatReussi = false;
  nombrePacks = 1;

  // Compteurs (en secondes)
  secondesOffre = 0;
  secondesReset = 0;
  private timer: any = null;

  constructor(private service: Service, private cdr: ChangeDetectorRef) {}

  // ── Cycle de vie ──

  ngOnInit(): void {
    this.charger();
  }

  ngOnDestroy(): void {
    this.stopperTimer();
  }

  // ── Chargement ──

  charger(): void {
    this.chargement = true;
    this.erreur = null;

    this.service.getInfosBoost().subscribe({
      next: (infos) => {
        this.infos = infos;
        this.secondesOffre = Math.max(0, infos.offre?.secondesRestantes ?? 0);
        this.secondesReset = Math.max(0, infos.quota?.secondesAvantReset ?? 0);
        this.chargement = false;
        this.demarrerTimer();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.chargement = false;
        this.erreur = err?.error?.erreur || 'Impossible de charger les offres. Réessayez dans un instant.';
        this.cdr.detectChanges();
      }
    });
  }

  // ── Compteurs ──

  private demarrerTimer(): void {
    this.stopperTimer();
    this.timer = setInterval(() => {
      if (this.secondesOffre > 0) this.secondesOffre--;
      if (this.secondesReset > 0) this.secondesReset--;

      // La réduction vient de se terminer : on recharge le prix réel
      if (this.secondesOffre === 0 && this.infos && this.infos.offre?.secondesRestantes > 0) {
        this.infos.offre.secondesRestantes = 0;
        this.charger();
        return;
      }
      // Minuit passé : le quota est rechargé
      if (this.secondesReset === 0 && this.infos && this.infos.quota?.secondesAvantReset > 0) {
        this.infos.quota.secondesAvantReset = 0;
        this.charger();
        return;
      }
      this.cdr.markForCheck();
    }, 1000);
  }

  private stopperTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private deuxChiffres(n: number): string {
    return n.toString().padStart(2, '0');
  }

  get offreHeures(): string { return this.deuxChiffres(Math.floor(this.secondesOffre / 3600)); }
  get offreMinutes(): string { return this.deuxChiffres(Math.floor((this.secondesOffre % 3600) / 60)); }
  get offreSecondes(): string { return this.deuxChiffres(this.secondesOffre % 60); }

  get resetFormate(): string {
    const s = this.secondesReset;
    return `${this.deuxChiffres(Math.floor(s / 3600))}:${this.deuxChiffres(Math.floor((s % 3600) / 60))}:${this.deuxChiffres(s % 60)}`;
  }

  // ── Prix ──

  formaterPrix(valeur: number | null | undefined): string {
    if (valeur == null) return '0,00 $';
    return valeur.toFixed(2).replace('.', ',') + ' $';
  }

  get totalMessages(): number {
    return (this.infos?.messagesParPack ?? 10) * this.nombrePacks;
  }

  get prixTotal(): number {
    return (this.infos?.offre.prixPackReduit ?? 0) * this.nombrePacks;
  }

  get prixTotalBase(): number {
    return (this.infos?.offre.prixPackBase ?? 0) * this.nombrePacks;
  }

  get aUneReduction(): boolean {
    return !!this.infos && this.infos.offre.pourcentageReduction > 0;
  }

  // ── Achat ──

  acheter(): void {
    if (!this.infos || this.achatEnCours) return;

    this.achatEnCours = true;
    this.erreur = null;

    this.service.acheterBoost(this.infos.offre.id, this.nombrePacks).subscribe({
      next: (res) => {
        this.achatEnCours = false;
        // Quand Konnect sera branché : redirection vers la page de paiement
        if (res.urlPaiement) {
          window.location.href = res.urlPaiement;
          return;
        }
        this.achatReussi = true;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.achatEnCours = false;
        if (err?.status === 409) {
          // L'offre a changé entre-temps : on recharge le nouveau prix
          this.charger();
          this.erreur = "L'offre a changé, le nouveau prix est affiché. Validez à nouveau pour continuer.";
        } else {
          this.erreur = err?.error?.erreur || "L'achat a échoué. Réessayez dans un instant.";
        }
        this.cdr.detectChanges();
      }
    });
  }

  // ── Navigation ──

  retour(): void {
    this.service.setActiveView('assistant');
  }
}