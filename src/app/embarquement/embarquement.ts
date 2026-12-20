import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Service } from '../service/service';

/** 🎫 Écran d'embarquement du conducteur : codes des billets, monté / absent. */
@Component({
  selector: 'app-embarquement',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="emb-fond" (click)="fermer.emit()">
      <div class="emb" (click)="$event.stopPropagation()">
        <div class="emb-haut">
          <h3>🎫 Embarquement</h3>
          <button type="button" class="emb-x" (click)="fermer.emit()" aria-label="Fermer">✕</button>
        </div>
        <p class="emb-trajet">{{ trajet?.villeDepart }} → {{ trajet?.villeArrivee }}</p>

        <form class="emb-code" (ngSubmit)="valider()">
          <input
            [(ngModel)]="code"
            name="code"
            maxlength="6"
            autocomplete="off"
            autocapitalize="characters"
            placeholder="Code du billet"
          />
          <button type="submit" [disabled]="code.trim().length < 6">Valider</button>
        </form>
        <p class="emb-msg" [class.erreur]="erreur" *ngIf="message">{{ message }}</p>

        <p class="emb-vide" *ngIf="!chargement && !passagers.length">Aucun passager confirmé pour ce trajet.</p>

        <div class="emb-passager" *ngFor="let p of passagers">
          <div>
            <strong>{{ p.passagerPrenom }} {{ p.passagerNom }}</strong>
            <small>{{ p.nombrePlaces }} place(s)<ng-container *ngIf="p.passagerTelephone"> · {{ p.passagerTelephone }}</ng-container></small>
            <small>
              <ng-container *ngIf="p.passagerNombreAvis > 0">⭐ {{ p.passagerNote }} ({{ p.passagerNombreAvis }} avis)</ng-container>
              <ng-container *ngIf="!p.passagerNombreAvis">Nouveau passager</ng-container>
              <ng-container *ngIf="p.passagerAbsences > 0"> · {{ p.passagerAbsences }} absence(s)</ng-container>
            </small>
          </div>
          <span class="emb-etat ok" *ngIf="p.embarque">✓ Monté</span>
          <span class="emb-etat ko" *ngIf="p.absent">Absent</span>
          <div class="emb-actions" *ngIf="!p.embarque">
            <button type="button" class="monte" (click)="marquer(p, true)">✓ Monté</button>
            <button type="button" class="absent" *ngIf="!p.absent" (click)="marquer(p, false)">Absent</button>
          </div>
          <!-- ⭐ Noter le passager après le départ -->
          <div class="emb-note" *ngIf="p.embarque && p.trajetCommence && !p.dejaNote">
            <span class="emb-etoiles">
              <button type="button" *ngFor="let e of [1, 2, 3, 4, 5]" [class.pleine]="e <= (notes[p.reservationId] || 0)" (click)="notes[p.reservationId] = e">★</button>
            </span>
            <button type="button" class="monte" [disabled]="!notes[p.reservationId]" (click)="noter(p)">Noter</button>
          </div>
          <span class="emb-etat ok" *ngIf="p.dejaNote">⭐ Noté</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .emb-fond { position: fixed; inset: 0; z-index: 3000; display: flex; align-items: flex-end; justify-content: center; background: rgba(0,0,0,.6); }
    .emb { width: min(520px, 100%); max-height: 88dvh; overflow-y: auto; padding: 18px 18px calc(18px + env(safe-area-inset-bottom)); border-radius: 22px 22px 0 0; background: #101c31; color: #f1f5f9; }
    @media (min-width: 700px) { .emb-fond { align-items: center; } .emb { border-radius: 22px; } }
    .emb-haut { display: flex; justify-content: space-between; align-items: center; }
    .emb-haut h3 { margin: 0; font-size: 1.15rem; }
    .emb-x { border: none; background: none; color: #94a3b8; font-size: 1.1rem; cursor: pointer; }
    .emb-trajet { margin: 2px 0 14px; color: #94a3b8; }
    .emb-code { display: flex; gap: 8px; }
    .emb-code input { flex: 1; min-width: 0; padding: 12px; border-radius: 12px; border: 1px solid rgba(255,255,255,.15); background: #16233b; color: #fff; font-size: 20px; letter-spacing: 4px; text-transform: uppercase; font-family: ui-monospace, monospace; }
    .emb-code button { padding: 0 18px; border: none; border-radius: 12px; background: #2dd4bf; color: #04211d; font-weight: 800; cursor: pointer; }
    .emb-code button:disabled { opacity: .5; }
    .emb-msg { margin: 8px 0 0; color: #5eead4; font-size: .88rem; }
    .emb-msg.erreur { color: #fca5a5; }
    .emb-vide { color: #94a3b8; margin-top: 16px; }
    .emb-passager { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,.07); }
    .emb-passager small { display: block; color: #94a3b8; }
    .emb-etat { padding: 3px 10px; border-radius: 999px; font-weight: 700; font-size: .78rem; }
    .emb-etat.ok { background: rgba(45,212,191,.15); color: #5eead4; }
    .emb-etat.ko { background: rgba(248,113,113,.15); color: #fca5a5; }
    .emb-actions { display: flex; gap: 6px; }
    .emb-actions button { padding: 7px 12px; border-radius: 10px; border: none; font-weight: 700; cursor: pointer; }
    .monte { background: #2dd4bf; color: #04211d; }
    .monte:disabled { opacity: .5; }
    .emb-note { display: flex; align-items: center; gap: 8px; width: 100%; }
    .emb-etoiles button { border: none; background: none; color: #475569; font-size: 1.5rem; cursor: pointer; padding: 0 2px; }
    .emb-etoiles button.pleine { color: #fbbf24; }
    .absent { background: rgba(248,113,113,.15); color: #fca5a5; }
  `],
})
export class EmbarquementComponent implements OnInit {
  @Input() trajet: any;
  @Output() fermer = new EventEmitter<void>();

  passagers: any[] = [];
  chargement = true;
  code = '';
  message = '';
  erreur = false;

  constructor(private service: Service, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.service.getListeEmbarquement(this.trajet.id).subscribe({
      next: (l) => {
        this.passagers = l ?? [];
        this.chargement = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.chargement = false;
        this.cdr.detectChanges();
      },
    });
  }

  valider(): void {
    this.service.validerCodeEmbarquement(this.trajet.id, this.code).subscribe({
      next: (r) => {
        this.erreur = false;
        this.message = `✓ ${r.passager} est monté (${r.nombrePlaces} place(s)). Bon voyage !`;
        this.code = '';
        this.charger();
      },
      error: (e: HttpErrorResponse) => {
        this.erreur = true;
        this.message = e.error?.message ?? 'Code refusé.';
        this.cdr.detectChanges();
      },
    });
  }

  // ⭐ Notes données aux passagers (par réservation)
  notes: Record<number, number> = {};

  noter(p: any): void {
    const note = this.notes[p.reservationId];
    const email = localStorage.getItem('email');
    if (!note || !email) return;
    this.service.user_dataill(email).subscribe((moi: any) => {
      this.service
        .creerAvis({ auteurId: moi.id, destinataireId: p.passagerId, trajetId: this.trajet.id, note, commentaire: '' })
        .subscribe({
          next: () => {
            this.erreur = false;
            this.message = `⭐ Merci ! ${p.passagerPrenom} a reçu votre note.`;
            this.charger();
          },
          error: (e: HttpErrorResponse) => {
            this.erreur = true;
            this.message = e.error?.message ?? "Impossible d'enregistrer la note.";
            this.cdr.detectChanges();
          },
        });
    });
  }

  marquer(p: any, present: boolean): void {
    if (!present && !window.confirm(`Marquer ${p.passagerPrenom} absent ? Il sera prévenu et l'absence sera comptée sur son profil.`)) return;
    this.service.marquerPresence(p.reservationId, present).subscribe({
      next: () => this.charger(),
      error: (e: HttpErrorResponse) => {
        this.erreur = true;
        this.message = e.error?.message ?? 'Action impossible.';
        this.cdr.detectChanges();
      },
    });
  }
}
