import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { SuiviService } from '../suivi-service';
import { PartageEnCours } from '../suivi';
import { SosComponent } from '../sos/sos';

/**
 * Bandeau du conducteur pendant le partage de position (visible sur toutes les pages) :
 * « Je suis arrivé au point de rendez-vous », SOS et « Terminer ».
 */
@Component({
  selector: 'app-partage-position',
  standalone: true,
  imports: [CommonModule, SosComponent],
  templateUrl: './partage-position.html',
  styleUrl: './partage-position.css',
})
export class PartagePositionComponent implements OnInit, OnDestroy {
  partage: PartageEnCours | null = null;
  erreurGps = '';
  actionEnCours = false;
  afficherSos = false;
  reduit = false;
  private abonnements: Subscription[] = [];

  constructor(private suiviService: SuiviService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.abonnements.push(
      this.suiviService.partage$.subscribe((p) => {
        this.partage = p;
        this.cdr.detectChanges();
      }),
      this.suiviService.erreurGps$.subscribe((e) => {
        this.erreurGps = e;
        this.cdr.detectChanges();
      })
    );
  }

  ngOnDestroy(): void {
    this.abonnements.forEach((a) => a.unsubscribe());
  }

  async arrive(): Promise<void> {
    if (this.actionEnCours) return;
    this.actionEnCours = true;
    try {
      await this.suiviService.signalerArrivee();
    } catch (e: any) {
      alert(e?.error?.message || "Impossible d'envoyer l'information.");
    }
    this.actionEnCours = false;
    this.cdr.detectChanges();
  }

  async terminer(): Promise<void> {
    if (!confirm('Arrêter le partage de votre position ?')) return;
    this.actionEnCours = true;
    await this.suiviService.arreterPartage();
    this.actionEnCours = false;
    this.cdr.detectChanges();
  }
}
