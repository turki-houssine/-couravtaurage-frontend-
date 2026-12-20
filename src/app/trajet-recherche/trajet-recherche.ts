import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { RechercheRecente, effacerRecherchesRecentes, enregistrerRecherche, lireRecherchesRecentes } from '../recherches-recentes';
import { Service } from '../service/service';
import { NavbarComponent } from '../navbar/navbar';
import { Utilisateur } from '../utilisateur';
import{ RechercheLangageTrajetResult}from '../recherche-langage-result'
import { LoginComponent } from '../forms/forms';
import { Router } from '@angular/router';

@Component({
  selector: 'app-trajet-recherche',
  standalone: true,
  imports: [CommonModule, RouterModule,FormsModule, DatePipe, NavbarComponent,LoginComponent],
  templateUrl: './trajet-recherche.html',
  styleUrl: './trajet-recherche.css'
})
export class TrajetRecherche implements OnInit {
  utilisateurId: number | null = null;

  // Liste complète des trajets disponibles (affichée par défaut)
  trajets: any[] = [];
  // Ce qui est réellement affiché à l'écran (trajets normaux, filtrés localement, OU résultats backend)
  trajetsFiltres: any[] = [];

  loading: boolean = true;
  error: boolean = false;
  latDepartResolu: number | null = null;
  lngDepartResolu: number | null = null;
  latArriveeResolu: number | null = null;
  lngArriveeResolu: number | null = null;

  // 👇 Recherche par lieu (début + fin)
  rechercheDepart: string = '';
  rechercheArrivee: string = '';
  rechercheIAEnCours: boolean = false;
  erreurRechercheIA: string | null = null;
  lieuDepartInterprete: string | null = null;
  lieuArriveeInterprete: string | null = null;
  modeIA: boolean = false; // true quand les résultats affichés viennent d'une recherche backend (itinéraire)

  // 👇 Indique quel mode a produit le résultat actuellement affiché
  dernierModeRecherche: 'sans-ia' | 'avec-ia' | null = null;

  // 👇 Debounce pour la recherche en direct côté backend (à chaque lettre tapée, quand les 2 champs sont remplis)
  private debounceRechercheLive: any = null;
  private readonly DELAI_DEBOUNCE_MS = 350;

  // 🎓 / 👩 Filtres rapides sur les résultats
  filtreEtudiants = false;
  filtreFemmes = false;
  filtreClim = false;
  filtreGrandBagage = false;
  filtreAnimaux = false;

  get trajetsVisibles(): any[] {
    const filtres = this.trajetsFiltres.filter(
      (t: any) =>
        (!this.filtreEtudiants || t.etudiant) &&
        (!this.filtreFemmes || t.femmesUniquement) &&
        (!this.filtreClim || t.climatisation) &&
        (!this.filtreGrandBagage || t.bagage === 'GRAND') &&
        (!this.filtreAnimaux || t.animaux)
    );
    return regrouperSeries(filtres);
  }

  // 🕘 Recherches récentes
  recherchesRecentes: RechercheRecente[] = lireRecherchesRecentes();

  relancerRecherche(r: RechercheRecente): void {
    this.rechercheDepart = r.depart;
    this.rechercheArrivee = r.arrivee;
    this.lancerRecherche('sans-ia');
  }

  effacerRecentes(): void {
    effacerRecherchesRecentes();
    this.recherchesRecentes = [];
  }

  // 🔔 Alertes de trajet
  alertes: { id: number; villeDepart: string; villeArrivee: string; date: string }[] = [];
  alerteDate = '';
  alerteMessage = '';
  alerteEnCours = false;

  constructor(private travelService: Service, private cdr: ChangeDetectorRef, private router: Router, private http: HttpClient) {}

  private entetesAlerte(): { headers: HttpHeaders } {
    const token = localStorage.getItem('token');
    return { headers: new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  // 🤝 Texte des badges de confiance renvoyés par le serveur
  libelleBadge(code: string): { texte: string; aide: string } {
    const badges: Record<string, { texte: string; aide: string }> = {
      EMAIL_VERIFIE: { texte: '✓ E-mail vérifié', aide: "Adresse e-mail confirmée" },
      TELEPHONE: { texte: '📞 Téléphone', aide: 'Numéro de téléphone renseigné' },
      TELEPHONE_VERIFIE: { texte: '📱 Téléphone vérifié', aide: 'Numéro confirmé par SMS' },
      PHOTO: { texte: '🖼️ Photo', aide: 'Photo de profil ajoutée' },
      CONDUCTEUR_FIABLE: { texte: '⭐ Conducteur fiable', aide: 'Au moins 3 avis et une note de 4,5 ou plus' },
      EXPERIMENTE: { texte: '🚗 Expérimenté', aide: 'Au moins 10 trajets proposés' },
    };
    return badges[code] ?? { texte: code, aide: '' };
  }

  get connecte(): boolean {
    return !!localStorage.getItem('token');
  }

  // 🙋 Mes demandes de trajet
  mesDemandes: any[] = [];
  demandeEnCours = false;

  chargerDemandes(): void {
    if (!this.connecte) return;
    this.travelService.getMesDemandesTrajet().subscribe({
      next: (d) => {
        this.mesDemandes = d ?? [];
        this.cdr.detectChanges();
      },
      error: () => {},
    });
  }

  publierDemande(): void {
    const depart = this.rechercheDepart.trim();
    const arrivee = this.rechercheArrivee.trim();
    if (!depart || !arrivee) {
      this.alerteMessage = "Écrivez d'abord le départ et l'arrivée.";
      return;
    }
    if (!this.alerteDate) {
      this.alerteMessage = 'Choisissez la date du voyage pour publier votre demande.';
      return;
    }
    this.demandeEnCours = true;
    this.travelService.creerDemandeTrajet({ villeDepart: depart, villeArrivee: arrivee, date: this.alerteDate, nombrePlaces: 1 }).subscribe({
      next: () => {
        this.demandeEnCours = false;
        this.alerteMessage = `✓ Demande publiée : les conducteurs qui font ${depart} → ${arrivee} la verront, et vous serez prévenu dès qu'un trajet est proposé.`;
        this.chargerDemandes();
      },
      error: (err: HttpErrorResponse) => {
        this.demandeEnCours = false;
        this.alerteMessage = err.error?.message ?? 'Impossible de publier la demande.';
        this.cdr.detectChanges();
      },
    });
  }

  supprimerDemande(id: number): void {
    this.travelService.supprimerDemandeTrajet(id).subscribe({
      next: () => {
        this.mesDemandes = this.mesDemandes.filter((d) => d.id !== id);
        this.cdr.detectChanges();
      },
    });
  }

  chargerAlertes(): void {
    if (!this.connecte) return;
    this.http.get<any[]>(`${environment.apiUrl}/api/alertes`, this.entetesAlerte()).subscribe({
      next: (a) => {
        this.alertes = a ?? [];
        this.cdr.detectChanges();
      },
      error: () => {},
    });
  }

  creerAlerte(): void {
    const depart = this.rechercheDepart.trim();
    const arrivee = this.rechercheArrivee.trim();
    if (!depart || !arrivee) {
      this.alerteMessage = "Écrivez d'abord le départ et l'arrivée.";
      return;
    }
    this.alerteEnCours = true;
    this.alerteMessage = '';
    this.http
      .post<any>(
        `${environment.apiUrl}/api/alertes`,
        { villeDepart: depart, villeArrivee: arrivee, date: this.alerteDate || null },
        this.entetesAlerte()
      )
      .subscribe({
        next: () => {
          this.alerteEnCours = false;
          this.alerteMessage = `✓ Vous serez prévenu dès qu'un trajet ${depart} → ${arrivee} est publié.`;
          this.alerteDate = '';
          this.chargerAlertes();
    this.chargerDemandes();
        },
        error: (err: HttpErrorResponse) => {
          this.alerteEnCours = false;
          this.alerteMessage = err.error?.message ?? "Impossible de créer l'alerte.";
          this.cdr.detectChanges();
        },
      });
  }

  supprimerAlerte(id: number): void {
    this.http.delete(`${environment.apiUrl}/api/alertes/${id}`, this.entetesAlerte()).subscribe({
      next: () => {
        this.alertes = this.alertes.filter((a) => a.id !== id);
        this.cdr.detectChanges();
      },
    });
  }

  ngOnInit(): void {
    this.chargerAlertes();
    const email = localStorage.getItem('email');
    if (email) {
      this.travelService.user_dataill(email).subscribe({
        next: (userData: Utilisateur) => {
          this.utilisateurId = userData.id ?? null;
          this.chargerTousLesTrajets();
        },
        error: () => {
          this.chargerTousLesTrajets();
        }
      });
    } else {
      this.chargerTousLesTrajets();
    }
  }

  retour(): void {
    this.travelService.showSearch();
  }

  chargerTousLesTrajets(): void {
    this.loading = true;
    this.error = false;

    this.travelService.getAllTrajets(this.utilisateurId ?? undefined).subscribe({
      next: (data: any) => {
        try {
          const listeTrajets = typeof data === 'string' ? JSON.parse(data) : data;
          if (listeTrajets && Array.isArray(listeTrajets)) {
            this.trajets = listeTrajets.filter((t: any) =>
              t && t.statut === 'DISPONIBLE' &&
              t.placesDisponibles !== undefined &&
              t.placesDisponibles > 0 &&
              this.estTrajetFutur(t)
            );
          } else {
            this.trajets = [];
          }
          // 👇 Affiche tous les trajets disponibles par défaut
          this.trajetsFiltres = [...this.trajets];
          this.modeIA = false;
          this.dernierModeRecherche = null;
          this.loading = false;
          this.cdr.detectChanges();
        } catch (e) {
          console.error("Erreur:", e);
          this.loading = false;
          this.error = true;
          this.cdr.detectChanges();
        }
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur serveur:', err);
        this.loading = false;
        this.error = true;
        this.cdr.detectChanges();
      }
    });
  }

  // 👇 Appelé à CHAQUE lettre tapée dans les deux champs (départ / arrivée).
  //
  //  - Un seul des deux champs rempli  -> filtre LOCAL instantané sur la liste déjà chargée
  //                                       (pas d'appel backend : pas besoin d'itinéraire complet).
  //  - Les deux champs remplis         -> recherche backend géocodée (debounce), comme avant,
  //                                       car il faut un départ ET une arrivée pour tracer un trajet.
  //  - Les deux champs vides           -> retour à la liste complète.
  onChampRechercheChange(): void {
    if (this.debounceRechercheLive) clearTimeout(this.debounceRechercheLive);

    const depart = this.rechercheDepart.trim();
    const arrivee = this.rechercheArrivee.trim();

    if (!depart && !arrivee) {
      this.reinitialiserRechercheIA();
      return;
    }

    if (depart && arrivee) {
      // Les deux champs sont remplis -> recherche backend (itinéraire) avec debounce
      this.debounceRechercheLive = setTimeout(() => {
        this.lancerRecherche('sans-ia');
      }, this.DELAI_DEBOUNCE_MS);
      return;
    }

    // Un seul champ rempli -> filtre local instantané, pas d'appel réseau
    this.filtrerLocalement(depart, arrivee);
  }

  // 👇 Filtre la liste déjà chargée par simple correspondance texte sur la ville
  // de départ et/ou d'arrivée. Utilisé quand un seul champ est rempli.
  private filtrerLocalement(depart: string, arrivee: string): void {
    const departLower = depart.toLowerCase();
    const arriveeLower = arrivee.toLowerCase();

    this.trajetsFiltres = this.trajets.filter((t: any) => {
      const villeDepartOk = !departLower || (t.villeDepart ?? '').toLowerCase().includes(departLower);
      const villeArriveeOk = !arriveeLower || (t.villeArrivee ?? '').toLowerCase().includes(arriveeLower);
      return villeDepartOk && villeArriveeOk;
    });

    this.modeIA = false;
    this.dernierModeRecherche = null;
    this.erreurRechercheIA = null;
    this.cdr.detectChanges();
  }

  // 👇 Bouton "Recherche" (IA) — déclenché explicitement sur clic ou Entrée.
  // Nécessite les deux champs (départ + arrivée) pour tracer un itinéraire.
  rechercherAvecIABouton(): void {
    if (this.debounceRechercheLive) clearTimeout(this.debounceRechercheLive);
    this.lancerRecherche('avec-ia');
  }

  // 👇 Logique commune aux deux modes de recherche backend
  private lancerRecherche(mode: 'sans-ia' | 'avec-ia'): void {
    const depart = this.rechercheDepart.trim();
    const arrivee = this.rechercheArrivee.trim();

    if (!depart || !arrivee) {
      this.erreurRechercheIA = "Merci de préciser un lieu de départ ET un lieu d'arrivée.";
      return;
    }

    this.rechercheIAEnCours = true;
    this.erreurRechercheIA = null;
    enregistrerRecherche(depart, arrivee);
    this.recherchesRecentes = lireRecherchesRecentes();

    const appel$ = mode === 'sans-ia'
      ? this.travelService.rechercherSansIA(depart, arrivee, 5)
      : this.travelService.rechercherAvecIA(depart, arrivee, 5);

    appel$.subscribe({
      next: (res: RechercheLangageTrajetResult) => {
        this.lieuDepartInterprete = res.lieuDepartInterprete ?? depart;
        this.lieuArriveeInterprete = res.lieuArriveeInterprete ?? arrivee;

        // 👇 on garde les coordonnées résolues pour les réutiliser au clic "Voir détails"
        this.latDepartResolu = res.latDepart;
        this.lngDepartResolu = res.lngDepart;
        this.latArriveeResolu = res.latArrivee;
        this.lngArriveeResolu = res.lngArrivee;

        this.trajetsFiltres = (res.trajets ?? [])
          .filter((r: any) => this.estTrajetFutur(r.trajet))
          .map((r: any) => ({
            ...r.trajet,
            prixEstime: r.prixEstime,
            distanceSegmentKm: r.distanceSegmentKm,
            distanceTotaleKm: r.distanceTotaleKm
          }));

        this.modeIA = true;
        this.dernierModeRecherche = mode;
        this.rechercheIAEnCours = false;
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        // Une recherche "live" (sans-ia) qui échoue reste silencieuse (pas d'alerte agressive
        // pendant la frappe) ; seule la recherche IA explicite affiche l'erreur.
        if (mode === 'avec-ia') {
          this.erreurRechercheIA = err.error?.message ?? "Je n'ai pas compris ces lieux, peux-tu préciser ?";
        }
        this.rechercheIAEnCours = false;
        this.cdr.detectChanges();
      }
    });
  }

  // 👇 Revenir à la liste complète des trajets disponibles
  reinitialiserRechercheIA(): void {
    this.modeIA = false;
    this.dernierModeRecherche = null;
    this.lieuDepartInterprete = null;
    this.lieuArriveeInterprete = null;
    this.erreurRechercheIA = null;
    this.rechercheIAEnCours = false;
    this.trajetsFiltres = [...this.trajets];
    this.cdr.detectChanges();
  }

  voirDetails(t: any): void {
    // 👇 vérifie si l'utilisateur est connecté avant d'afficher le détail
    const email = localStorage.getItem('email');
    const token = localStorage.getItem('token');

    if (!email || !token) {
      this.router.navigate(['/login']);
      return;
    }

    if (this.modeIA && t.distanceSegmentKm != null) {
      this.travelService.showTrajetDetail(t.id, {
        trajetId: t.id,
        latDepart: this.latDepartResolu!,
        lngDepart: this.lngDepartResolu!,
        latArrivee: this.latArriveeResolu!,
        lngArrivee: this.lngArriveeResolu!,
        lieuDepartTexte: this.lieuDepartInterprete ?? this.rechercheDepart,
        lieuArriveeTexte: this.lieuArriveeInterprete ?? this.rechercheArrivee
      });
    } else {
      this.travelService.showTrajetDetail(t.id, null);
    }
  }

  private estTrajetFutur(t: any): boolean {
    return t?.dateDepart && new Date(t.dateDepart).getTime() > Date.now();
  }
}

/**
 * 🔁 Un trajet régulier n'apparaît qu'une fois (sa prochaine date),
 * avec le nombre de dates et les jours de la semaine.
 */
export function regrouperSeries(trajets: any[]): any[] {
  const parSerie = new Map<string, any[]>();
  const resultat: any[] = [];
  for (const t of trajets) {
    if (!t?.serieId) {
      resultat.push(t);
      continue;
    }
    if (!parSerie.has(t.serieId)) {
      parSerie.set(t.serieId, []);
      resultat.push(t.serieId);
    }
    parSerie.get(t.serieId)!.push(t);
  }
  return resultat.map((x) => {
    if (typeof x !== 'string') return x;
    const dates = parSerie.get(x)!.sort((a, b) => new Date(a.dateDepart).getTime() - new Date(b.dateDepart).getTime());
    const jours = new Map<number, string>();
    for (const d of dates) {
      const date = new Date(d.dateDepart);
      jours.set((date.getDay() + 6) % 7, date.toLocaleDateString('fr-FR', { weekday: 'short' }));
    }
    return {
      ...dates[0],
      nbDatesSerie: dates.length,
      joursSerie: [...jours.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]).join(', '),
    };
  });
}
