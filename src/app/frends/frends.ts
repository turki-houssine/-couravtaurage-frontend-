import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Service } from '../service/service';
import { NavbarComponent } from '../navbar/navbar';
import { RouterModule, Router } from '@angular/router';
import { DemandeAmi } from '../demande-ami';
import { Utilisateur } from '../utilisateur';
import { Vehicule } from '../service/service';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-frends',
  standalone: true,
  imports: [CommonModule, NavbarComponent, RouterModule,FormsModule],
  templateUrl: './frends.html',
  styleUrl: './frends.css',
})
export class Frends implements OnInit {
   // 👇 AJOUT 'recherche' au type
   activeTab: 'accueil' | 'suggestions' | 'amis' | 'demandes' | 'recherche' = 'accueil';
   demandesRecues: DemandeAmi[] = [];
   utilisateur: Utilisateur | null = null;
   suggestions: any[] = [];
   amis: any[] = [];
   demandesEnvoyees: Set<number> = new Set();
  showProfilModal = false;
 

  profilSelectionne: any = null;
  vehiculesProfil: Vehicule[] = [];
  showDemandesEnvoyeesModal = false;
  demandesEnvoyeesListe: DemandeAmi[] = [];
  loading = true;
  rechercheTerme = '';
  resultatsRecherche: any[] = [];
  rechercheLoading = false;
  rechercheEffectuee = false;
  private rechercheTimeout: any;
  constructor(
    private service: Service,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const email = localStorage.getItem('email');
    if (!email) return;

    this.service.user_dataill(email).subscribe({
      next: (user: Utilisateur) => {
        this.utilisateur = user;
        this.chargerSuggestions();
        this.chargerAmis();
        this.chargerDemandesEnvoyees();
        this.chargerDemandesRecues();
        this.cdr.detectChanges();
      }
    });
  }

  retour(): void {
    this.router.navigate(['/home']);
  }

  chargerDemandesRecues(): void {
    if (!this.utilisateur?.id) return;
    this.service.getDemandesRecues(this.utilisateur.id).subscribe({
      next: (data: DemandeAmi[]) => {
        this.demandesRecues = data;
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('Erreur demandes reçues:', err)
    });
  }

  accepterDemande(demande: DemandeAmi): void {
    this.service.repondreDemandeAmi(demande.id, true).subscribe({
      next: () => {
        this.demandesRecues = this.demandesRecues.filter((d: DemandeAmi) => d.id !== demande.id);
        this.chargerAmis();
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('Erreur acceptation:', err)
    });
  }

  refuserDemande(demande: DemandeAmi): void {
    this.service.repondreDemandeAmi(demande.id, false).subscribe({
      next: () => {
        this.demandesRecues = this.demandesRecues.filter((d: DemandeAmi) => d.id !== demande.id);
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('Erreur refus:', err)
    });
  }

  chargerSuggestions(): void {
    if (!this.utilisateur?.id) return;
    this.loading = true;
    this.service.getSuggestions(this.utilisateur.id).subscribe({
      next: (data: any[]) => {
        this.suggestions = data;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('❌ Erreur suggestions:', err);
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  chargerAmis(): void {
    if (!this.utilisateur?.id) return;
    this.service.getAmis(this.utilisateur.id).subscribe({
      next: (data: any[]) => {
        this.amis = data;
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('❌ Erreur amis:', err)
    });
  }

  chargerDemandesEnvoyees(): void {
    if (!this.utilisateur?.id) return;
    // CORRECTION : Utiliser getDemandesEnvoyees au lieu de getDemandesRecues
    this.service.getDemandesEnvoyees(this.utilisateur.id).subscribe({
      next: (demandes: any[]) => {
        demandes.forEach((d: any) => this.demandesEnvoyees.add(d.destinataire?.id));
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('Erreur chargement demandes envoyées:', err)
    });
  }

  dejaEnvoye(userId: number): boolean {
    return this.demandesEnvoyees.has(userId);
  }

  envoyerDemande(user: any): void {
    if (!this.utilisateur?.id) return;
    this.service.envoyerDemandeAmi({
      expediteurId: this.utilisateur.id,
      destinataireId: user.id
    }).subscribe({
      next: () => {
        this.demandesEnvoyees.add(user.id);
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('❌ Erreur:', err.error?.message)
    });
  }

  initiales(user: any): string {
    return (user?.prenom?.charAt(0) ?? '') + (user?.nom?.charAt(0) ?? '');
  }

  supprimerAmi(ami: any): void {
    if (!this.utilisateur?.id) return;
    const confirmation = confirm(`Supprimer ${ami.prenom} ${ami.nom} de vos amis ?`);
    if (!confirmation) return;

    this.service.supprimerAmitie(this.utilisateur.id, ami.id).subscribe({
      next: () => {
        this.amis = this.amis.filter((a: any) => a.id !== ami.id);
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('Erreur suppression amitié:', err)
    });
  }
  voirProfil(user: any): void {
    // Affichage immédiat avec les données déjà connues (évite un modal vide le temps du chargement)
    this.profilSelectionne = user;
    this.vehiculesProfil = [];
    this.showProfilModal = true;
  
    // 🆕 Récupération du profil COMPLET (stats, date d'inscription, note, etc.)
    this.service.getUserById(user.id).subscribe({
      next: (data: Utilisateur) => {
        this.profilSelectionne = { ...user, ...data };
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        console.error('Erreur chargement profil complet:', err);
        // on garde les données partielles déjà affichées
      }
    });
  
    this.service.getVehiculesByUtilisateur(user.id).subscribe({
      next: (data: Vehicule[]) => {
        this.vehiculesProfil = data;
        this.cdr.detectChanges();
      },
      error: () => {
        this.vehiculesProfil = [];
        this.cdr.detectChanges();
      }
    });
  }

  fermerProfilModal(): void {
    this.showProfilModal = false;
    this.profilSelectionne = null;
  }

  ouvrirDemandesEnvoyees(): void {
    this.chargerDemandesEnvoyeesListe();
    this.showDemandesEnvoyeesModal = true;
  }

  fermerDemandesEnvoyeesModal(): void {
    this.showDemandesEnvoyeesModal = false;
  }

  chargerDemandesEnvoyeesListe(): void {
    if (!this.utilisateur?.id) return;
    this.service.getDemandesEnvoyees(this.utilisateur.id).subscribe({
      next: (data: DemandeAmi[]) => {
        this.demandesEnvoyeesListe = data.filter((d: DemandeAmi) => d.statut === 'EN_ATTENTE');
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('Erreur demandes envoyées:', err)
    });
  }

  annulerDemande(demande: DemandeAmi): void {
    this.service.supprimerDemandeAmi(demande.id).subscribe({
      next: () => {
        this.demandesEnvoyeesListe = this.demandesEnvoyeesListe.filter((d: DemandeAmi) => d.id !== demande.id);
        this.demandesEnvoyees.delete((demande as any).destinataire?.id);
        this.cdr.detectChanges();
      },
      error: (err: any) => console.error('Erreur annulation:', err)
    });
  }

  onRechercheInput(): void {
    // Debounce : on attend 300ms après la dernière frappe avant d'appeler l'API
    clearTimeout(this.rechercheTimeout);

    const terme = this.rechercheTerme.trim();
    if (terme.length === 0) {
      this.resultatsRecherche = [];
      this.rechercheEffectuee = false;
      this.cdr.detectChanges();
      return;
    }

    this.rechercheTimeout = setTimeout(() => {
      this.lancerRecherche(terme);
    }, 300);
  }

  lancerRecherche(terme: string): void {
    this.rechercheLoading = true;
    this.rechercheEffectuee = true;

    this.service.rechercherUtilisateurs(terme, 0, 20).subscribe({
      next: (res) => {
        // On exclut l'utilisateur connecté des résultats
        this.resultatsRecherche = res.content.filter(u => u.id !== this.utilisateur?.id);
        this.rechercheLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Erreur recherche utilisateurs:', err);
        this.resultatsRecherche = [];
        this.rechercheLoading = false;
        this.cdr.detectChanges();
      }
    });
   
  }
  photoUrl(user: any): string {
    return user?.photoUrl
      ? this.service.getPhotoUrl(user.photoUrl)
      : '/user1.png';
  }

  viderRecherche(): void {
    this.rechercheTerme = '';
    this.resultatsRecherche = [];
    this.rechercheEffectuee = false;
  }
}