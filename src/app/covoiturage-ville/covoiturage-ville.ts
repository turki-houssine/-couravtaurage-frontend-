import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Meta, Title } from '@angular/platform-browser';
import { inject } from '@angular/core';
import { Subscription } from 'rxjs';
import { environment } from '../../environments/environment';
import { AXES_POPULAIRES, VILLES_POPULAIRES, nomVille } from './villes';

/** 🔎 Page publique « Covoiturage Tunis → Sousse », pensée pour Google et pour les nouveaux visiteurs. */
@Component({
  selector: 'app-covoiturage-ville',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './covoiturage-ville.html',
  styleUrl: './covoiturage-ville.css',
})
export class CovoiturageVille implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private http = inject(HttpClient);
  private title = inject(Title);
  private meta = inject(Meta);
  private document = inject(DOCUMENT);
  private cdr = inject(ChangeDetectorRef);
  private sub?: Subscription;

  depart = '';
  arrivee = '';
  departSlug = '';
  arriveeSlug = '';
  trajets: any[] = [];
  chargement = true;
  villes = VILLES_POPULAIRES;

  get autresAxes(): [string, string][] {
    return AXES_POPULAIRES.filter(
      ([d, a]) =>
        !(d === this.departSlug && a === this.arriveeSlug) &&
        (d === this.departSlug || a === this.arriveeSlug || d === this.arriveeSlug || a === this.departSlug)
    ).slice(0, 10);
  }

  nom = nomVille;

  ngOnInit(): void {
    this.sub = this.route.paramMap.subscribe((p) => {
      this.departSlug = (p.get('depart') ?? '').toLowerCase();
      this.arriveeSlug = (p.get('arrivee') ?? '').toLowerCase();
      this.depart = nomVille(this.departSlug);
      this.arrivee = nomVille(this.arriveeSlug);
      this.majReferencement();
      this.charger();
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.title.setTitle('Courvoiturage — covoiturage en Tunisie');
    this.lienCanonique(null);
  }

  private charger(): void {
    this.chargement = true;
    const params: Record<string, string> = {};
    if (this.depart) params['depart'] = this.depart;
    if (this.arrivee) params['arrivee'] = this.arrivee;
    this.http.get<any[]>(`${environment.apiUrl}/trajets/ville`, { params }).subscribe({
      next: (t) => {
        this.trajets = (t ?? []).filter((x) => (x.placesDisponibles ?? 0) > 0);
        this.chargement = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.trajets = [];
        this.chargement = false;
        this.cdr.detectChanges();
      },
    });
  }

  private majReferencement(): void {
    const axe = this.arrivee ? `${this.depart} → ${this.arrivee}` : `depuis ${this.depart}`;
    const titre = `Covoiturage ${axe} | Courvoiturage Tunisie`;
    const description = this.arrivee
      ? `Trouvez un covoiturage de ${this.depart} à ${this.arrivee} : trajets entre particuliers, prix partagé, conducteurs vérifiés et avis. Réservez votre place en quelques secondes.`
      : `Covoiturages au départ de ${this.depart} vers toute la Tunisie : trajets entre particuliers, prix partagé et conducteurs vérifiés.`;
    this.title.setTitle(titre);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: titre });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:type', content: 'website' });
    const chemin = this.arriveeSlug ? `/covoiturage/${this.departSlug}/${this.arriveeSlug}` : `/covoiturage/${this.departSlug}`;
    this.lienCanonique(`https://courvoiturage.vercel.app${chemin}`);
  }

  private lienCanonique(url: string | null): void {
    let lien = this.document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!url) {
      lien?.remove();
      return;
    }
    if (!lien) {
      lien = this.document.createElement('link');
      lien.rel = 'canonical';
      this.document.head.appendChild(lien);
    }
    lien.href = url;
  }

  ouvrir(t: any): void {
    this.router.navigate(['/home'], { queryParams: { trajet: t.id } });
  }

  publier(): void {
    this.router.navigate(['/newtrajet']);
  }
}
