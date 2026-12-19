import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Service } from '../service/service';
import { Utilisateur } from '../utilisateur';

type FiltreRole = 'TOUS' | 'SUPER_ADMIN' | 'ADMIN' | 'USER';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [CommonModule, DatePipe, FormsModule],
  templateUrl: './admin-users-component.html',
  styleUrls: ['./admin-users-component.css']
})
export class AdminComponent implements OnInit {

  utilisateurs: Utilisateur[] = [];
  currentUserRole: string = '';
  currentUserId: number | null = null;

  messageSucces: string = '';
  erreur: string = '';
  chargement: boolean = true;

  // Recherche + filtre par rôle
  recherche: string = '';
  filtreActif: FiltreRole = 'TOUS';

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.currentUserRole = localStorage.getItem('role') || '';
    this.currentUserId = Number(localStorage.getItem('userId')) || null;
    this.chargerUtilisateurs();
  }

  chargerUtilisateurs(): void {
    this.chargement = true;
    this.service.getTousLesUtilisateursPourAdmin().subscribe({
      next: (data: Utilisateur[]) => {
        this.utilisateurs = data;
        this.chargement = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.erreur = 'Erreur lors du chargement des utilisateurs.';
        this.chargement = false;
        this.cdr.detectChanges();
        console.error('Erreur lors du chargement des utilisateurs', err);
      }
    });
  }

  // ── 📊 CARTES STATISTIQUES (haut de page) ──
  get nbMembres(): number {
    return this.utilisateurs.length;
  }

  get nbSuperAdmins(): number {
    return this.utilisateurs.filter(u => this.normaliserRole(u.role) === 'SUPER_ADMIN').length;
  }

  get nbAdmins(): number {
    return this.utilisateurs.filter(u => this.normaliserRole(u.role) === 'ADMIN').length;
  }

  get nbUsers(): number {
    return this.utilisateurs.filter(u => this.normaliserRole(u.role) === 'USER').length;
  }

  // Si votre modèle Utilisateur n'a pas encore "nombreTrajets", ça retombera juste à 0
  get nbTrajetsCumules(): number {
    return this.utilisateurs.reduce((total, u) => total + (Number((u as any).nombreTrajets) || 0), 0);
  }

  // ── 🔍 RECHERCHE + FILTRE PAR RÔLE ──
  setFiltre(role: FiltreRole): void {
    this.filtreActif = role;
  }

  normaliserRole(role: string | undefined | null): FiltreRole {
    if (!role) return 'USER';
    const r = role.replace('ROLE_', '').toUpperCase();
    if (r === 'SUPER_ADMIN') return 'SUPER_ADMIN';
    if (r === 'ADMIN') return 'ADMIN';
    return 'USER';
  }

  get utilisateursFiltres(): Utilisateur[] {
    const terme = this.recherche.trim().toLowerCase();

    return this.utilisateurs.filter(u => {
      const correspondRole = this.filtreActif === 'TOUS' || this.normaliserRole(u.role) === this.filtreActif;
      if (!correspondRole) return false;
      if (!terme) return true;

      const nomComplet = `${u.prenom || ''} ${u.nom || ''}`.toLowerCase();
      const email = (u.email || '').toLowerCase();
      const tel = (u.telephone || '').toLowerCase();

      return nomComplet.includes(terme) || email.includes(terme) || tel.includes(terme);
    });
  }

  // ── 🖼️ AVATAR (photo réelle si dispo, sinon image par défaut user1.png) ──
  getAvatarUrl(u: Utilisateur): string {
    const photo = (u as any).photoUrl;
    return photo ? this.service.getPhotoUrl(photo) : '/user1.png';
  }

  // Petite rotation sur les icônes utilisateur, stable par id
  getRotation(u: Utilisateur): string {
    const id = u.id || 0;
    const angle = (id % 7) - 3; // entre -3° et +3°
    return `rotate(${angle}deg)`;
  }

  // ── ✅ COMPTE NON VÉRIFIÉ ──
  estNonVerifie(u: Utilisateur): boolean {
    return (u as any).estVerifie === false;
  }

  // ── PERMISSIONS ──
  peutChangerRole(u: Utilisateur): boolean {
    return u.id !== this.currentUserId;
  }

  peutModifierRole(u: Utilisateur): boolean {
    if (!this.peutChangerRole(u)) return false;

    // Compte non vérifié : suppression seulement, pas de changement de rôle
    if (this.estNonVerifie(u)) return false;

    const estSuperAdmin = this.currentUserRole.includes('SUPER_ADMIN');
    const estAdmin = this.currentUserRole.includes('ADMIN');

    if (estSuperAdmin) return true;
    if (estAdmin) return this.normaliserRole(u.role) === 'USER';
    return false;
  }

  peutSupprimer(cible: Utilisateur): boolean {
    if (!this.peutChangerRole(cible)) return false;

    const roleCible = this.normaliserRole(cible.role);
    const estSuperAdmin = this.currentUserRole.includes('SUPER_ADMIN');
    const estAdmin = this.currentUserRole.includes('ADMIN');

    // Compte non vérifié : tout admin peut le supprimer (sauf un super admin)
    if (this.estNonVerifie(cible) && (estSuperAdmin || estAdmin)) {
      return roleCible !== 'SUPER_ADMIN';
    }

    if (estSuperAdmin) return roleCible === 'USER' || roleCible === 'ADMIN';
    if (estAdmin) return roleCible === 'USER';
    return false;
  }

  // Libellé dynamique du bouton, ex: "Passer en super admin"
  libelleProchainRole(u: Utilisateur): string {
    const estSuperAdmin = this.currentUserRole.includes('SUPER_ADMIN');
    const ordreRoles: Array<'USER' | 'ADMIN' | 'SUPER_ADMIN'> = estSuperAdmin
      ? ['USER', 'ADMIN', 'SUPER_ADMIN']
      : ['USER', 'ADMIN'];

    const roleActuel = this.normaliserRole(u.role);
    const indexActuel = ordreRoles.indexOf(roleActuel as any);
    const nouveauRole = ordreRoles[(indexActuel + 1) % ordreRoles.length];

    const labels: Record<string, string> = {
      USER: 'Rétrograder en user',
      ADMIN: 'Passer en admin',
      SUPER_ADMIN: 'Passer en super admin'
    };

    return labels[nouveauRole];
  }

  supprimerUtilisateur(id: number | undefined, nomComplet: string): void {
    if (id === undefined) {
      this.erreur = 'Impossible de supprimer : identifiant utilisateur manquant.';
      return;
    }

    if (confirm(`Êtes-vous sûr de vouloir supprimer ${nomComplet} ?`)) {
      this.service.supprimerUtilisateurParAdmin(id).subscribe({
        next: () => {
          this.utilisateurs = this.utilisateurs.filter((u: Utilisateur) => u.id !== id);
          this.messageSucces = `${nomComplet} a été supprimé avec succès.`;
          this.erreur = '';
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.erreur = 'Erreur lors de la suppression.';
          console.error(err);
          this.cdr.detectChanges();
        }
      });
    }
  }

  changerRole(u: Utilisateur): void {
    if (u.id === undefined) {
      this.erreur = 'Impossible de modifier : identifiant utilisateur manquant.';
      return;
    }
    if (!this.peutChangerRole(u)) {
      this.erreur = 'Vous ne pouvez pas modifier votre propre rôle.';
      return;
    }

    const estSuperAdmin = this.currentUserRole.includes('SUPER_ADMIN');
    const ordreRoles: Array<'USER' | 'ADMIN' | 'SUPER_ADMIN'> = estSuperAdmin
      ? ['USER', 'ADMIN', 'SUPER_ADMIN']
      : ['USER', 'ADMIN'];

    const indexActuel = ordreRoles.indexOf(this.normaliserRole(u.role) as any);
    const nouveauRole = ordreRoles[(indexActuel + 1) % ordreRoles.length];

    this.service.changerRoleUtilisateurParAdmin(u.id, nouveauRole).subscribe({
      next: (updatedUser: Utilisateur) => {
        const index = this.utilisateurs.findIndex((x: Utilisateur) => x.id === u.id);
        if (index !== -1) this.utilisateurs[index] = updatedUser;
        this.messageSucces = `Rôle de ${u.prenom} ${u.nom} mis à jour : ${nouveauRole}.`;
        this.erreur = '';
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.erreur = 'Erreur lors du changement de rôle.';
        console.error(err);
        this.cdr.detectChanges();
      }
    });
  }
}