import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

const CLE_CONTACT = 'contactUrgence';

/**
 * Bouton SOS : appel direct des secours tunisiens et envoi de la position à un proche.
 * Le numéro du proche reste sur le téléphone (localStorage), il n'est jamais envoyé au serveur.
 */
@Component({
  selector: 'app-sos',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './sos.html',
  styleUrl: './sos.css',
})
export class SosComponent {
  /** Lien de suivi en direct à joindre au message (facultatif) */
  @Input() lienSuivi: string | null = null;
  /** Texte qui décrit le trajet (ex. « Kélibia → Tunis ») */
  @Input() descriptionTrajet = '';
  @Output() fermer = new EventEmitter<void>();

  readonly secours = [
    { numero: '197', nom: 'Police', icone: '🚓' },
    { numero: '190', nom: 'SAMU (urgence médicale)', icone: '🚑' },
    { numero: '198', nom: 'Protection civile', icone: '🚒' },
  ];

  contact = '';
  modifierContact = false;
  envoiEnCours = false;
  erreur = '';

  constructor() {
    try {
      this.contact = localStorage.getItem(CLE_CONTACT) || '';
    } catch {
      /* rien */
    }
    this.modifierContact = !this.contact;
  }

  enregistrerContact(): void {
    const numero = this.nettoyer(this.contact);
    if (numero.length < 8) {
      this.erreur = 'Numéro invalide (8 chiffres, ou avec +216).';
      return;
    }
    this.erreur = '';
    this.contact = numero;
    try {
      localStorage.setItem(CLE_CONTACT, numero);
    } catch {
      /* rien */
    }
    this.modifierContact = false;
  }

  /** Récupère la position, puis ouvre WhatsApp ou les SMS avec le message prêt. */
  envoyerPosition(canal: 'whatsapp' | 'sms'): void {
    this.erreur = '';
    if (!this.contact) {
      this.modifierContact = true;
      return;
    }
    if (!('geolocation' in navigator)) {
      this.ouvrir(canal, null);
      return;
    }
    this.envoiEnCours = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.envoiEnCours = false;
        this.ouvrir(canal, pos.coords);
      },
      () => {
        // Même sans GPS, on envoie le message (avec le lien de suivi s'il existe)
        this.envoiEnCours = false;
        this.ouvrir(canal, null);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
    );
  }

  private ouvrir(canal: 'whatsapp' | 'sms', coords: GeolocationCoordinates | null): void {
    const lignes = ["🆘 J'ai besoin d'aide pendant mon covoiturage" + (this.descriptionTrajet ? ` (${this.descriptionTrajet})` : '') + '.'];
    if (coords) {
      lignes.push(`📍 Ma position : https://maps.google.com/?q=${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}`);
    }
    if (this.lienSuivi) {
      lignes.push(`🚗 Suivre le trajet en direct : ${this.lienSuivi}`);
    }
    const texte = encodeURIComponent(lignes.join('\n'));
    const numero = this.nettoyer(this.contact);

    if (canal === 'whatsapp') {
      const international = numero.startsWith('+') ? numero.slice(1) : numero.length === 8 ? '216' + numero : numero;
      window.open(`https://wa.me/${international}?text=${texte}`, '_blank');
    } else {
      window.location.href = `sms:${numero}?body=${texte}`;
    }
  }

  private nettoyer(numero: string): string {
    return (numero || '').replace(/[^\d+]/g, '');
  }
}
