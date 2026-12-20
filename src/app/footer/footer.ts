import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Service } from '../service/service';

interface FooterLink {
  label: string;
  vueActive: string;
}

interface FooterColumn {
  titre: string;
  liens: FooterLink[];
  publique: boolean; // 👈 AJOUTÉ — true = visible même si non connecté
}

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './footer.html',
  styleUrl: './footer.css'
})
export class Footer implements OnInit {

  anneeCourante = new Date().getFullYear();

  // 👇 AJOUTÉ — état de connexion, comme dans navbar
  estConnecte: boolean = false;

  // 👇 MODIFIÉ — chaque colonne porte maintenant "publique"
  colonnes: FooterColumn[] = [
    {
      titre: 'Navigation',
      publique: true, // 👈 toujours visible/cliquable
      liens: [
        { label: 'Accueil', vueActive: 'accueil' },
        { label: 'Rechercher un trajet', vueActive: 'search' },
        { label: 'Carte interactive', vueActive: 'carte' },
        { label: 'Assistant IA', vueActive: 'assistant' } // 👈 AJOUTÉ
      ]
    },
    {
      titre: 'Social',
      publique: false, // 👈 masqué si non connecté
      liens: [
        { label: 'Amis', vueActive: 'frends' },
        { label: 'Messages', vueActive: 'messanger' },
        { label: 'Notifications', vueActive: 'notifications' }
      ]
    },
    {
      titre: 'Mon compte',
      publique: false, // 👈 masqué si non connecté
      liens: [
        { label: 'Mon profil', vueActive: 'profile' },
        { label: 'Mes trajets', vueActive: 'trips' },
        { label: 'Mes réservations', vueActive: 'reservations' },
        { label: 'Panier', vueActive: 'panier' }
      ]
    },
    {
      titre: 'Légal',
      publique: true, // 👈 toujours visible/cliquable
      liens: [
        { label: 'Confidentialité', vueActive: 'donnees' },
        { label: 'Contact', vueActive: 'contact' },
        { label: 'Cookies', vueActive: 'cookies' },
        { label: "Conditions d'utilisation", vueActive: 'cgu' }
      ]
    }
  ];

  // 👇 AJOUTÉ — getter utilisé dans le template pour filtrer les colonnes
  get colonnesVisibles(): FooterColumn[] {
    return this.colonnes.filter(c => c.publique || this.estConnecte);
  }

  reseauxSociaux: { nom: string; url: string; icone: string }[] = [
    { nom: 'Facebook', url: 'https://www.facebook.com/share/1BbDcrEhDx/', icone: 'facebook' },
    { nom: 'Instagram', url: 'https://www.instagram.com/turkihoussine?igsh=bTZtaGU4eGNhenI0&igsi=bTZtaGU4eGNhenI0', icone: 'instagram' },
    { nom: 'X', url: 'https://x.com/turkihoussine', icone: 'x' },
    { nom: 'LinkedIn', url: 'https://www.linkedin.com/in/mohamed-houssine-turki-69b570338', icone: 'linkedin' }
  ];

  emailNewsletter = '';
  newsletterEnvoyee = false;

  constructor(private travelService: Service) {}

  // 👇 AJOUTÉ — même logique que navbar : connecté seulement si email + token présents
  ngOnInit(): void {
    const email = localStorage.getItem('email');
    const token = localStorage.getItem('token');
    this.estConnecte = !!email && !!token;
  }

  onNewsletterSubmit(): void {
    const email = this.emailNewsletter.trim();
    if (!email || !email.includes('@') || !email.includes('.')) {
      return;
    }
    console.log('📩 Inscription newsletter :', email);
    this.newsletterEnvoyee = true;
    this.emailNewsletter = '';

    setTimeout(() => (this.newsletterEnvoyee = false), 3000);
  }

  naviguerVersVue(vueActive?: string): void {
    if (!vueActive) return;

    // 👇 AJOUTÉ — sécurité : bloque toute navigation privée si non connecté
    // (empêche un clic "fantôme" même si l'élément DOM restait accessible)
    const vuesPrivees = ['frends', 'messanger', 'notifications', 'profile', 'trips', 'reservations', 'panier'];
    if (!this.estConnecte && vuesPrivees.includes(vueActive)) {
      return;
    }

    switch (vueActive) {
      case 'accueil':          this.travelService.showAccueil(); break;
      case 'search':           this.travelService.showSearch(); break;
      case 'carte':            this.travelService.showCarteInteractive(); break;
      case 'assistant':        this.travelService.showAssistant(); break; // 👈 AJOUTÉ
      case 'frends':           this.travelService.setActiveView('frends'); this.travelService.closeSidebar(); break;
      case 'messanger':        this.travelService.setActiveView('messanger'); this.travelService.closeSidebar(); break;
      case 'notifications':    this.travelService.showNotifications(); break;
      case 'profile':          this.travelService.showProfile(); break;
      case 'trips':            this.travelService.showTrips(); break;
      case 'reservations':     this.travelService.showReservations(); break;
      case 'panier':           this.travelService.showPanier(); break;

      case 'donnees':          this.travelService.showDonnees(); break;
      case 'contact':          this.travelService.showContact(); break;
      case 'cookies':          this.travelService.showCookies(); break;
      case 'cgu':               this.travelService.showConditions(); break;

      default:
        console.warn('⚠️ Vue inconnue demandée depuis le footer :', vueActive);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  goToHome(): void { this.naviguerVersVue('accueil'); }
  goToSearch(): void { this.naviguerVersVue('search'); }
  goToTrips(): void { this.naviguerVersVue('trips'); }
  goToFrends(): void { this.naviguerVersVue('frends'); }
  goToCarte(): void { this.naviguerVersVue('carte'); }
  goToProfile(): void { this.naviguerVersVue('profile'); }

}