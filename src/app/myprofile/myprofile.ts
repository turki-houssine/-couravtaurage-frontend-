import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Service, Vehicule } from '../service/service';
import { NavbarComponent } from '../navbar/navbar';
import { Utilisateur } from '../utilisateur';
import { Kart3dViewerComponent } from '../design/design';
import { timeout, catchError } from 'rxjs/operators';
import { of } from 'rxjs';

@Component({
  selector: 'app-myprofile',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, NavbarComponent, Kart3dViewerComponent],
  templateUrl: './myprofile.html',
  styleUrl: './myprofile.css',
})
export class Myprofile implements OnInit {
  currentYear = new Date().getFullYear(); // 🆕 AJOUTÉ — pour limiter le champ "Année"
  showVehiculePhotoLightbox = false;
  vehiculePhotoSelectionnee: string | null = null;
  showPhotoLightbox = false;
  selectedFile: File | null = null;
  previewUrl: string | null = null;
  uploadEnCours: boolean = false;
  photoError: string | null = null;
  utilisateur: Utilisateur | null = null;
  vehicules: Vehicule[] = [];
  loading: boolean = true;
  loadingVehicules: boolean = false;
  error: boolean = false;

  showVehiculeModal = false;
  modeEdition = false;
  vehiculeEnCours: Partial<Vehicule> = {};
  vehiculeError: string | null = null;
  vehiculeEnvoi = false;

  showVehicules: boolean = false;

  showEditModal = false;
  utilisateurEnCours: Partial<Utilisateur> = {};
  editError: string | null = null;
  editEnvoi = false;

  selectedVehiculeFile: File | null = null;
  previewVehiculeUrl: string | null = null;

  // --- Viewer 3D véhicule ---
  show3dViewer = false;
  vehicule3dColor = '#ff2d4d';
  vehicule3dTitle = '';

  private readonly couleurToHex: Record<string, string> = {
    rouge: '#e11d2e',
    bleu: '#2563eb',
    vert: '#16a34a',
    noir: '#111318',
    blanc: '#f4f7f8',
    gris: '#6b7280',
    jaune: '#eab308',
    orange: '#f97316',
    violet: '#8b5cf6',
    marron: '#78350f',
    beige: '#d6c7a1',
    argent: '#c0c5cb',
  };

  // 🌱 Économies et CO₂ évité
  // 📱 Vérification du téléphone par SMS
  sms: { actif: boolean; verifie: boolean } | null = null;
  smsCodeEnvoye = false;
  smsCode = '';
  smsMessage = '';

  private optionsAuth() {
    const token = localStorage.getItem('token');
    return { headers: new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  chargerStatutSms(): void {
    this.http.get<any>(`${environment.apiUrl}/api/telephone/statut`, this.optionsAuth()).subscribe({
      next: (s) => {
        this.sms = s;
        this.cdr.detectChanges();
      },
      error: () => {},
    });
  }

  envoyerCodeSms(): void {
    this.smsMessage = '';
    this.http.post<any>(`${environment.apiUrl}/api/telephone/envoyer-code`, {}, this.optionsAuth()).subscribe({
      next: (r) => {
        this.smsCodeEnvoye = true;
        this.smsMessage = r?.message ?? 'Code envoyé.';
        this.cdr.detectChanges();
      },
      error: (e) => {
        this.smsMessage = e?.error?.message ?? "Le code n'a pas pu être envoyé.";
        this.cdr.detectChanges();
      },
    });
  }

  verifierCodeSms(): void {
    this.http.post<any>(`${environment.apiUrl}/api/telephone/verifier`, { code: this.smsCode }, this.optionsAuth()).subscribe({
      next: (r) => {
        this.smsMessage = r?.message ?? '✅ Numéro vérifié !';
        this.smsCodeEnvoye = false;
        this.smsCode = '';
        this.chargerStatutSms();
      },
      error: (e) => {
        this.smsMessage = e?.error?.message ?? 'Code incorrect.';
        this.cdr.detectChanges();
      },
    });
  }

  // 💰 Mes revenus (6 derniers mois)
  revenus: any[] = [];
  revenusMax = 1;

  get revenusTotal(): number {
    return this.revenus.reduce((s, m) => s + (m.gainsDt || 0), 0);
  }

  nomMois(m: string): string {
    const [a, mo] = m.split('-').map(Number);
    return new Date(a, mo - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
  }

  economies: {
    trajetsPassager: number;
    kmPassager: number;
    economiePassagerDt: number;
    trajetsConducteur: number;
    passagersTransportes: number;
    gainsConducteurDt: number;
    co2EviteKg: number;
  } | null = null;

  // ⭐ Détail des avis reçus comme conducteur
  criteres: { ponctualite: number | null; conduite: number | null; proprete: number | null; nombreAvis: number } | null = null;

  constructor(
    private travelService: Service,
    private cdr: ChangeDetectorRef,
    private http: HttpClient
  ) {}

  private chargerConfiance(utilisateurId: number): void {
    const token = localStorage.getItem('token');
    const options = { headers: new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {}) };
    this.http.get<any>(`${environment.apiUrl}/api/stats/economies`, options).subscribe({
      next: (e) => {
        this.economies = e;
        this.cdr.detectChanges();
      },
      error: () => {},
    });
    this.chargerStatutSms();
    this.http.get<any[]>(`${environment.apiUrl}/api/stats/revenus`, options).subscribe({
      next: (r) => {
        const mois = r ?? [];
        this.revenus = mois.some((m) => m.trajets > 0) ? mois : [];
        this.revenusMax = Math.max(1, ...mois.map((m) => m.gainsDt || 0));
        this.cdr.detectChanges();
      },
      error: () => {},
    });
    this.http.get<any>(`${environment.apiUrl}/api/avis/criteres/${utilisateurId}`, options).subscribe({
      next: (c) => {
        this.criteres = c && (c.ponctualite != null || c.conduite != null || c.proprete != null) ? c : null;
        this.cdr.detectChanges();
      },
      error: () => {},
    });
  }

  // 🎁 Parrainage
  parrainage: { code: string; lien: string; filleuls: number } | null = null;
  lienParrainageCopie = false;

  private chargerParrainage(): void {
    const token = localStorage.getItem('token');
    const options = { headers: new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {}) };
    this.http.get<any>(`${environment.apiUrl}/api/parrainage/moi`, options).subscribe({
      next: (p) => {
        this.parrainage = p;
        this.cdr.detectChanges();
      },
      error: () => {},
    });
  }

  async partagerParrainage(): Promise<void> {
    if (!this.parrainage) return;
    const texte = `🚗 Rejoins-moi sur Courvoiturage, le covoiturage en Tunisie ! Inscris-toi avec mon lien :`;
    const nav: any = navigator;
    if (nav.share) {
      try {
        await nav.share({ title: 'Courvoiturage', text: texte, url: this.parrainage.lien });
        return;
      } catch {
        /* annulé : on copie */
      }
    }
    try {
      await navigator.clipboard.writeText(texte + ' ' + this.parrainage.lien);
      this.lienParrainageCopie = true;
      this.cdr.detectChanges();
      setTimeout(() => {
        this.lienParrainageCopie = false;
        this.cdr.detectChanges();
      }, 2500);
    } catch {
      /* rien */
    }
  }

  get lienWhatsappParrainage(): string {
    if (!this.parrainage) return '#';
    return 'https://wa.me/?text=' + encodeURIComponent('🚗 Rejoins-moi sur Courvoiturage, le covoiturage en Tunisie : ' + this.parrainage.lien);
  }

  // 🏅 Niveau (mêmes règles que le serveur)
  get niveau(): { code: string; libelle: string; suivant: string } {
    const u: any = this.utilisateur;
    const trajets = u?.nombreTrajets ?? 0;
    const avis = u?.nombreAvisConducteur ?? 0;
    const note = u?.noteMoyenneConducteur ?? 0;
    if (trajets >= 30 && avis >= 10 && note >= 4.6)
      return { code: 'AMBASSADEUR', libelle: '👑 Ambassadeur', suivant: 'Niveau maximum atteint, bravo !' };
    if (trajets >= 10 && avis >= 3 && note >= 4.2)
      return { code: 'CONFIRME', libelle: '🥇 Conducteur confirmé', suivant: 'Ambassadeur : 30 trajets, 10 avis et 4,6 ★' };
    if (trajets >= 3)
      return { code: 'REGULIER', libelle: '🥈 Conducteur régulier', suivant: 'Confirmé : 10 trajets, 3 avis et 4,2 ★' };
    return { code: 'DEBUTANT', libelle: '🌱 Nouveau conducteur', suivant: 'Régulier : 3 trajets proposés' };
  }

  // Badges affichés sur le profil (mêmes règles que le serveur)
  get badges(): string[] {
    const u: any = this.utilisateur;
    if (!u) return [];
    const b: string[] = [];
    if (u.estVerifie) b.push('✓ E-mail vérifié');
    if (u.telephone) b.push('📞 Téléphone');
    if (u.photoUrl) b.push('🖼️ Photo');
    if ((u.nombreAvisConducteur ?? 0) >= 3 && (u.noteMoyenneConducteur ?? 0) >= 4.5) b.push('⭐ Conducteur fiable');
    if ((u.nombreTrajets ?? 0) >= 10) b.push('🚗 Expérimenté');
    return b;
  }

  ngOnInit(): void {
    const email = localStorage.getItem('email');

    if (!email) {
      this.loading = false;
      this.error = true;
      this.cdr.detectChanges();
      return;
    }

    this.travelService.user_dataill(email).pipe(
      timeout(10000),
      catchError((err: HttpErrorResponse) => {
        console.error('🔴 Erreur ou timeout :', err);
        this.error = true;
        this.loading = false;
        this.cdr.detectChanges();
        return of(null);
      })
    ).subscribe((userData: Utilisateur | null) => {
      if (userData) {
        this.utilisateur = userData;
        if (userData.id) {
          this.chargerVehicules(userData.id);
          this.chargerConfiance(userData.id);
          this.chargerParrainage();
        }
      }
      this.loading = false;
      this.cdr.detectChanges();
    });
  }

  chargerVehicules(utilisateurId: number): void {
    this.loadingVehicules = true;
    this.cdr.detectChanges();

    this.travelService.getVehiculesByUtilisateur(utilisateurId).pipe(
      catchError((err: HttpErrorResponse) => {
        console.error('🔴 Erreur chargement véhicules :', err);
        this.loadingVehicules = false;
        this.cdr.detectChanges();
        return of([]);
      })
    ).subscribe((data: Vehicule[]) => {
      this.vehicules = data;
      this.loadingVehicules = false;
      this.cdr.detectChanges();
    });
  }

  ouvrirAjoutVehicule(): void {
    this.modeEdition = false;
    this.vehiculeEnCours = {
      marque: '',
      modele: '',
      couleur: '',
      immatriculation: '',
      nombrePlaces: 4
    };
    this.vehiculeError = null;
    this.showVehiculeModal = true;
    this.cdr.detectChanges();
  }

  ouvrirModifierVehicule(vehicule: Vehicule): void {
    this.modeEdition = true;
    this.vehiculeEnCours = { ...vehicule };
    this.vehiculeError = null;
    this.showVehiculeModal = true;
    this.cdr.detectChanges();
  }

  fermerVehiculeModal(): void {
    this.showVehiculeModal = false;
    this.cdr.detectChanges();
  }

  supprimerVehicule(vehicule: Vehicule): void {
    const confirmation = confirm(`Supprimer le véhicule ${vehicule.marque} ${vehicule.modele} ?`);
    if (!confirmation) return;

    this.travelService.supprimerVehicule(vehicule.id).subscribe({
      next: () => {
        this.vehicules = this.vehicules.filter((v: Vehicule) => v.id !== vehicule.id);
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        console.error('Erreur suppression véhicule :', err);
        alert('Impossible de supprimer ce véhicule.');
        this.cdr.detectChanges();
      }
    });
  }

  retour(): void {
    this.travelService.showSearch();
    this.cdr.detectChanges();
  }

  toggleVehicules(): void {
    this.showVehicules = !this.showVehicules;
    this.cdr.detectChanges();
  }

  ouvrirModifierUtilisateur(): void {
    this.utilisateurEnCours = {
      nom: this.utilisateur?.nom,
      prenom: this.utilisateur?.prenom,
      email: this.utilisateur?.email,
      telephone: this.utilisateur?.telephone,
      dateNaissance: this.toDateInput(this.utilisateur?.dateNaissance),
      genre: this.utilisateur?.genre,
      bio: this.utilisateur?.bio,
      ville: this.utilisateur?.ville,
      adresse: this.utilisateur?.adresse,
      accepteMusique: this.utilisateur?.accepteMusique ?? true,
      accepteAnimaux: this.utilisateur?.accepteAnimaux ?? false,
      accepteFumeur: this.utilisateur?.accepteFumeur ?? false,
    };
    this.editError = null;
    this.showEditModal = true;
    this.cdr.detectChanges();
  }

  fermerEditModal(): void {
    this.showEditModal = false;
    this.cdr.detectChanges();
  }

  validerModificationUtilisateur(): void {
    if (!this.utilisateur?.id) return;

    this.editEnvoi = true;
    this.editError = null;
    this.cdr.detectChanges();

    this.travelService.modifierUtilisateur(this.utilisateur.id, this.utilisateurEnCours).subscribe({
      next: (updated: Utilisateur) => {
        this.utilisateur = updated;
        this.editEnvoi = false;
        this.showEditModal = false;
        this.cdr.detectChanges();
      },
      error: (err: HttpErrorResponse) => {
        this.editEnvoi = false;
        this.editError = err.error?.message || 'Erreur lors de la modification.';
        this.cdr.detectChanges();
      }
    });
  }

  private toDateInput(iso: string | undefined): string {
    if (!iso) return '';
    return iso.substring(0, 10);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const fichier = input.files[0];

      if (!fichier.type.startsWith('image/')) {
        this.photoError = 'Le fichier doit être une image.';
        this.cdr.detectChanges();
        return;
      }
      if (fichier.size > 5 * 1024 * 1024) {
        this.photoError = 'L\'image ne doit pas dépasser 5 Mo.';
        this.cdr.detectChanges();
        return;
      }

      this.selectedFile = fichier;
      this.photoError = null;
      this.cdr.detectChanges();

      const reader = new FileReader();
      reader.onload = () => {
        this.previewUrl = reader.result as string;
        this.cdr.detectChanges();
      };
      reader.readAsDataURL(fichier);
    }
  }

  annulerSelectionPhoto(): void {
    this.selectedFile = null;
    this.previewUrl = null;
    this.photoError = null;
    this.cdr.detectChanges();
  }

  uploaderPhoto(): void {
    if (!this.selectedFile || !this.utilisateur?.id) return;

    this.uploadEnCours = true;
    this.photoError = null;
    this.cdr.detectChanges();

    this.travelService.uploaderPhotoProfil(this.utilisateur.id, this.selectedFile).subscribe({
      next: (res) => {
        if (this.utilisateur) {
          this.utilisateur.photoUrl = res.photoUrl;
        }
        this.selectedFile = null;
        this.previewUrl = null;
        this.uploadEnCours = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Erreur upload photo:', err);
        this.photoError = 'Erreur lors de l\'envoi de la photo.';
        this.uploadEnCours = false;
        this.cdr.detectChanges();
      }
    });
  }

  getPhotoAffichee(): string | null {
    if (!this.utilisateur?.photoUrl) return null;
    return this.travelService.getPhotoUrl(this.utilisateur.photoUrl);
  }

  ouvrirPhotoEnGrand(): void {
    if (this.getPhotoAffichee()) {
      this.showPhotoLightbox = true;
      this.cdr.detectChanges();
    }
  }

  fermerPhotoLightbox(): void {
    this.showPhotoLightbox = false;
    this.cdr.detectChanges();
  }

  onVehiculeFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const fichier = input.files[0];
      if (!fichier.type.startsWith('image/')) return;

      this.selectedVehiculeFile = fichier;
      const reader = new FileReader();
      reader.onload = () => {
        this.previewVehiculeUrl = reader.result as string;
        this.cdr.detectChanges();
      };
      reader.readAsDataURL(fichier);
    }
  }

  validerVehicule(): void {
    if (!this.utilisateur?.id) return;

    this.vehiculeEnvoi = true;
    this.vehiculeError = null;
    this.cdr.detectChanges();

    const apresEnregistrement = (vehiculeId: number) => {
      if (this.selectedVehiculeFile) {
        this.travelService.uploaderPhotoVehicule(vehiculeId, this.selectedVehiculeFile).subscribe({
          next: (res) => {
            const v = this.vehicules.find(v => v.id === vehiculeId);
            if (v) v.photoUrl = res.photoUrl;
            this.selectedVehiculeFile = null;
            this.previewVehiculeUrl = null;
            this.vehiculeEnvoi = false;
            this.showVehiculeModal = false;
            this.cdr.detectChanges();
          },
          error: () => {
            this.vehiculeEnvoi = false;
            this.vehiculeError = 'Véhicule enregistré mais erreur lors de l\'envoi de la photo.';
            this.cdr.detectChanges();
          }
        });
      } else {
        this.vehiculeEnvoi = false;
        this.showVehiculeModal = false;
        this.cdr.detectChanges();
      }
    };

    if (this.modeEdition && this.vehiculeEnCours.id) {
      this.travelService.modifierVehicule(this.vehiculeEnCours.id, this.vehiculeEnCours).subscribe({
        next: (updated: Vehicule) => {
          const index = this.vehicules.findIndex((v: Vehicule) => v.id === updated.id);
          if (index !== -1) this.vehicules[index] = updated;
          apresEnregistrement(updated.id);
        },
        error: (err: HttpErrorResponse) => {
          this.vehiculeEnvoi = false;
          this.vehiculeError = err.error?.message || 'Erreur lors de la modification.';
          this.cdr.detectChanges();
        }
      });
    } else {
      const nouveauVehicule = { ...this.vehiculeEnCours, proprietaireId: this.utilisateur.id };
      this.travelService.creerVehicule(nouveauVehicule).subscribe({
        next: (cree: Vehicule) => {
          this.vehicules.push(cree);
          apresEnregistrement(cree.id);
        },
        error: (err: HttpErrorResponse) => {
          this.vehiculeEnvoi = false;
          this.vehiculeError = err.error?.message || "Erreur lors de l'ajout.";
          this.cdr.detectChanges();
        }
      });
    }
  }

  getPhotoVehicule(vehicule: Vehicule): string | null {
    if (!vehicule.photoUrl) return null;
    return this.travelService.getPhotoUrl(vehicule.photoUrl);
  }

  ouvrirPhotoVehiculeEnGrand(vehicule: Vehicule): void {
    const url = this.getPhotoVehicule(vehicule);
    if (url) {
      this.vehiculePhotoSelectionnee = url;
      this.showVehiculePhotoLightbox = true;
      this.cdr.detectChanges();
    }
  }

  fermerPhotoVehiculeLightbox(): void {
    this.showVehiculePhotoLightbox = false;
    this.vehiculePhotoSelectionnee = null;
    this.cdr.detectChanges();
  }

  /**
   * Ouvre le viewer 3D pour un véhicule donné.
   * Convertit la couleur (texte FR) du véhicule en hex pour le viewer three.js.
   */
  ouvrirVue3D(vehicule: Vehicule): void {
    this.vehicule3dColor = this.resoudreCouleurHex(vehicule.couleur);
    this.vehicule3dTitle = `${vehicule.marque} ${vehicule.modele}`;
    this.show3dViewer = true;
    this.cdr.detectChanges();
  }

  fermerVue3D(): void {
    this.show3dViewer = false;
    this.cdr.detectChanges();
  }

  private resoudreCouleurHex(couleur: string | undefined): string {
    if (!couleur) return '#ff2d4d';
    const cle = couleur.trim().toLowerCase();
    return this.couleurToHex[cle] ?? '#ff2d4d';
  }

  /**
   * Copies the current profile URL to the clipboard, with a graceful
   * fallback for browsers without Clipboard API support.
   */
  partagerProfil(): void {
    const url = window.location.href;

    if (navigator.share) {
      navigator.share({
        title: `${this.utilisateur?.prenom ?? ''} ${this.utilisateur?.nom ?? ''}`.trim(),
        url
      }).catch(() => {
        /* user cancelled share dialog, nothing to do */
      });
      return;
    }

    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        alert('Lien du profil copié dans le presse-papiers !');
      }).catch(() => {
        alert(url);
      });
    } else {
      alert(url);
    }
  }
  getFanStyle(index: number): { [key: string]: string } {
    const total = this.vehicules.length;
    const mid = (total - 1) / 2;
    const offset = index - mid;
  
    return {
      transform: `translate(${offset * 16}px, ${Math.abs(offset) * 12}px) rotate(${offset * 6}deg)`,
      'z-index': `${10 - Math.abs(offset)}`
    };
  }
}