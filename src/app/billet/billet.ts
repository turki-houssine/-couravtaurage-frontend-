import { AfterViewInit, Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

/** 🎫 Billet d'embarquement du passager : code + QR code, à montrer au conducteur. */
@Component({
  selector: 'app-billet',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="billet-fond" (click)="fermer.emit()">
      <div class="billet" (click)="$event.stopPropagation()">
        <p class="billet-titre">🎫 Billet d'embarquement</p>
        <p class="billet-trajet">{{ trajet }}</p>
        <p class="billet-date">{{ date | date: "EEEE d MMMM 'à' HH:mm" : '' : 'fr' }}</p>
        <canvas #qr class="billet-qr"></canvas>
        <p class="billet-code">{{ code }}</p>
        <p class="billet-aide">Montrez ce code au conducteur au moment de monter. Il le saisit ou le scanne.</p>
        <button type="button" (click)="fermer.emit()">Fermer</button>
      </div>
    </div>
  `,
  styles: [`
    .billet-fond { position: fixed; inset: 0; z-index: 3000; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(0,0,0,.65); }
    .billet { width: min(360px, 100%); padding: 22px; border-radius: 22px; background: #fff; color: #0b1524; text-align: center; }
    .billet-titre { margin: 0; font-weight: 800; font-size: 1.05rem; }
    .billet-trajet { margin: 6px 0 0; font-weight: 700; }
    .billet-date { margin: 2px 0 12px; color: #475569; font-size: .85rem; text-transform: capitalize; }
    .billet-qr { width: 220px; height: 220px; }
    .billet-code { margin: 8px 0 4px; font-size: 2rem; font-weight: 900; letter-spacing: 6px; font-family: ui-monospace, monospace; }
    .billet-aide { margin: 0 0 14px; color: #475569; font-size: .8rem; }
    .billet button { width: 100%; padding: 11px; border: none; border-radius: 12px; background: #0b1524; color: #fff; font-weight: 700; cursor: pointer; }
  `],
})
export class BilletComponent implements AfterViewInit {
  @Input() code = '';
  @Input() trajet = '';
  @Input() date: string | undefined;
  @Output() fermer = new EventEmitter<void>();
  @ViewChild('qr') qr!: ElementRef<HTMLCanvasElement>;

  async ngAfterViewInit(): Promise<void> {
    // Chargé seulement à l'ouverture du billet (bibliothèque QR téléchargée à la demande)
    const QRCode = await import('qrcode');
    await QRCode.toCanvas(this.qr.nativeElement, this.code, { width: 220, margin: 1 });
  }
}
