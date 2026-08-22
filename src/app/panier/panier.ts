import { Component, OnInit, Input, OnChanges, SimpleChanges, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { Service,CheckoutData } from '../service/service'; // 👈 adapte le chemin selon l'emplacement réel
import { ReservationAffichee } from '../reservation-affichee'; // 👈 adapte le chemin vers ton fichier de modèle
import { PaiementRequest, MethodePaiement } from '../paiement'; // 👈 adapte le chemin vers ton fichier de modèle
import { ItemPanier } from '../item-panier';
import { Utilisateur } from '../utilisateur';

@Component({
  selector: 'app-panier',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './panier.html',
  styleUrl: './panier.css',
})
export class Panier implements OnInit, OnChanges {
  @Input() utilisateur: Utilisateur | null = null;

  // ── État ──
  items: ItemPanier[] = [];
  chargement = true;
  erreur = '';
  succes = '';
  utilisateurId = 0;

  // ── Paiement (méthode choisie, transmise au checkout) ──
  methode: MethodePaiement = 'CARTE_BANCAIRE';

  methodesDisponibles: MethodePaiement[] = [
    'CARTE_BANCAIRE',
    'ESPECES',
    'VIREMENT',
    'PORTEFEUILLE',
  ];

  /** Statuts qui rendent une réservation éligible au paiement. */
  private readonly STATUT_ELIGIBLE = 'CONFIRME';

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef,
    private router: Router
  ) {}

  ngOnInit(): void {
    if (this.utilisateur?.id) {
      this.utilisateurId = this.utilisateur.id;
      this.chargerPanier();
    } else {
      this.erreur = 'Utilisateur non identifié. Veuillez vous reconnecter.';
      this.chargement = false;
      this.cdr.detectChanges();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['utilisateur'] && this.utilisateur?.id && this.utilisateurId === 0) {
      this.utilisateurId = this.utilisateur.id;
      this.chargerPanier();
    }
  }

  // ── Chargement du panier ──
  // ⚠️ Le backend renvoie une structure PLATE (villeDepart, villeArrivee, conducteurNom,
  // conducteurPrenom, trajetId directement sur la réservation) et NE renvoie PAS le prix
  // par place. On récupère donc le prix de chaque trajet distinct via getTrajetById().
  chargerPanier(): void {
    this.chargement = true;
    this.erreur = '';

    this.service.getReservationsByPassager(this.utilisateurId).subscribe({
      next: (data: ReservationAffichee[]) => {
        const eligibles = data.filter(
          (r) => r.statut === this.STATUT_ELIGIBLE && !r.annulePourNonReponse
        );

        if (eligibles.length === 0) {
          this.items = [];
          this.chargement = false;
          this.cdr.detectChanges();
          return;
        }

        // trajetId uniques à interroger pour récupérer le prix par place
        const trajetIds = [...new Set(eligibles.map((r) => r.trajetId))];

        const requetesTrajets = trajetIds.map((id) =>
          this.service.getTrajetById(id).pipe(
            map((trajet) => ({ id, prixParPlace: trajet?.prixParPlace ?? 0 })),
            catchError(() => of({ id, prixParPlace: 0 }))
          )
        );

        forkJoin(requetesTrajets).subscribe((resultats) => {
          const prixParTrajetId = new Map<number, number>(
            resultats.map((r) => [r.id, r.prixParPlace])
          );

          this.items = eligibles.map((r) => {
            const prixParPlace = prixParTrajetId.get(r.trajetId) ?? 0;
            return {
              ...r,
              prixTotal: prixParPlace * r.nombrePlaces,
            };
          });

          this.chargement = false;
          this.cdr.detectChanges();
        });
      },
      error: (err) => {
        console.error('Erreur lors du chargement du panier', err);
        this.erreur = 'Impossible de charger votre panier.';
        this.chargement = false;
        this.cdr.detectChanges();
      },
    });
  }

  get total(): number {
    return this.items.reduce((somme, item) => somme + item.prixTotal, 0);
  }

  // ── Retirer un item (n'annule pas la réservation, la masque juste de ce panier) ──
  retirerDuPanier(item: ItemPanier): void {
    const confirmation = confirm(
      'Retirer cette réservation du panier ? Elle reste confirmée mais ne sera plus proposée au paiement ici tant que la page n\'est pas rechargée.'
    );
    if (!confirmation) return;

    this.items = this.items.filter((i) => i.id !== item.id);
    this.cdr.detectChanges();
  }

  // ── Paiement d'un item : redirige vers la page /paiement avec les infos du checkout ──
 
  // ── Paiement de tout le panier : idem, on transmet la liste complète ──
  

  // ── Helpers d'affichage ──
  // 👈 Structure plate : plus de item.trajet?.xxx, tout est directement sur item.
  villeDepart(item: ItemPanier): string {
    return item.villeDepart ?? 'Départ inconnu';
  }

  villeArrivee(item: ItemPanier): string {
    return item.villeArrivee ?? 'Arrivée inconnue';
  }

  nomConducteur(item: ItemPanier): string {
    return `${item.conducteurPrenom ?? ''} ${item.conducteurNom ?? ''}`.trim();
  }

  libelleMethode(methode: string): string {
    switch (methode) {
      case 'CARTE_BANCAIRE': return 'Carte bancaire';
      case 'ESPECES': return 'Espèces';
      case 'VIREMENT': return 'Virement';
      case 'PORTEFEUILLE': return 'Portefeuille';
      default: return methode;
    }
  }
  payerItem(item: any): void {
    const data: CheckoutData = {
      mode: 'unique',
      methode: this.methode,
      utilisateurId: this.utilisateurId, // adapte selon ta propriété
      items: [{
        reservationId: item.id, // adapte selon le nom réel du champ
        trajetId: item.trajetId,
        montant: item.prixTotal,
        villeDepart: this.villeDepart(item),
        villeArrivee: this.villeArrivee(item),
        nomConducteur: this.nomConducteur(item),
      }],
    };
    this.service.lancerCheckout(data);
  }
  
  payerTout(): void {
    const data: CheckoutData = {
      mode: 'groupe',
      methode: this.methode,
      utilisateurId: this.utilisateurId,
      items: this.items.map(item => ({
        reservationId: item.id,
        trajetId: item.trajetId,
        montant: item.prixTotal,
        villeDepart: this.villeDepart(item),
        villeArrivee: this.villeArrivee(item),
        nomConducteur: this.nomConducteur(item),
      })),
    };
    this.service.lancerCheckout(data);
  }
}