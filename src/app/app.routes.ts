import { Routes } from '@angular/router';
import { LoginComponent } from './forms/forms';
import { HomeComponent } from './home/home';
import { Creer } from './creer/creer';
import { HomeDetaill } from './home-detaill/home-detaill';
import { TrajetRecherche } from './trajet-recherche/trajet-recherche';
import { TrajetDetaill } from './trajet-detaill/trajet-detaill';
import { Mytrajet } from './mytrajet/mytrajet';
import { NotificationComponent } from './notification/notification';
import { Frends } from './frends/frends';
import { Messanger } from './messanger/messanger';
import { VerifyEmailComponent } from './verify-email/verify-email';
import { ResetPassword } from './reset-password/reset-password';
import { ForgotPasswordComponent } from './forgot-password-component/forgot-password-component';
import { Newtrajet } from './newtrajet/newtrajet';
import { MesReservations } from './mes-reservations/mes-reservations';
import { Panier } from './panier/panier';
import { authGuard } from './auth-guard';
import { Accueil } from './accueil/accueil';
import { VerificationAttenteComponent } from './verification-attente/verification-attente';
import { Contact } from './contact/contact';
import { CookiesComponent } from './cookies/cookies';
import{DonneesComponent} from'./donnees/donnees';
import { CguComponent } from './cgu/cgu';


export const routes: Routes = [
  // 👇 UNE SEULE redirection par défaut
  { path: '', redirectTo: 'home', pathMatch: 'full' },

  // 🚪 Authentification
  { path: 'login', component: LoginComponent },
  { path: 'register', component: Creer },
  { path: 'verify', component: VerifyEmailComponent },
  { path: 'reinitialiser-mot-de-passe', component: ResetPassword },
  { path: 'mot-de-passe-oublie', component: ForgotPasswordComponent },

  // 🏠 Navigation publique
  { path: 'accueil', component: Accueil },
  { path: 'home', component: HomeDetaill },
  { path: 'home-detaill', component: HomeDetaill },
  { path: 'home-detaill/:id', component: HomeDetaill },
  { path: 'recherche', component: TrajetRecherche },
  // 🔎 Pages publiques « Covoiturage Tunis → Sousse » (référencement Google)
  {
    path: 'covoiturage/:depart/:arrivee',
    loadComponent: () => import('./covoiturage-ville/covoiturage-ville').then((m) => m.CovoiturageVille),
  },
  {
    path: 'covoiturage/:depart',
    loadComponent: () => import('./covoiturage-ville/covoiturage-ville').then((m) => m.CovoiturageVille),
  },
  { path: 'trajet-detaill/:id', component: TrajetDetaill },
  {
    path: 'map',
    loadComponent: () => import('./carte-interactive/carte-interactive').then(m => m.CarteInteractiveComponent)
  }, // 👈 AJOUTÉ — carte interactive

  // 📩 Contact — la page est PUBLIQUE (coordonnées visibles par tous),
  // mais l'envoi du formulaire (POST) exige un compte connecté, géré
  // directement dans le composant Contact (pas d'authGuard sur la route).
  { path: 'contact', component: Contact },

  // 👥 Social — protégé
  { path: 'frends', component: Frends, canActivate: [authGuard] },
  { path: 'messanger', component: Messanger, canActivate: [authGuard] },
  { path: 'notification', component: NotificationComponent, canActivate: [authGuard] },

  // 👤 Compte — protégé
  {
    path: 'profile',
    loadComponent: () => import('./myprofile/myprofile').then(m => m.Myprofile),
    canActivate: [authGuard]
  },
  { path: 'mytrajet', component: Mytrajet, canActivate: [authGuard] },
  { path: 'newtrajet', component: Newtrajet, canActivate: [authGuard] },
  { path: 'panier', component: Panier, canActivate: [authGuard] },
  {
    path: 'paiement',
    loadComponent: () => import('./paiement/paiement').then(m => m.Paiement),
    canActivate: [authGuard]
  },
  {
    path: 'mes-reservations',
    loadComponent: () => import('./mes-reservations/mes-reservations').then(m => m.MesReservations),
    canActivate: [authGuard]
  },

  // 🛡️ Administration — protégé
  {
    path: 'admin/users',
    loadComponent: () => import('./admin-users-component/admin-users-component').then(m => m.AdminComponent),
    canActivate: [authGuard]
  },
  { path: 'verification-attente', component: VerificationAttenteComponent },
  { path: 'cookies', component: CookiesComponent },
  { path: 'donnees', component:  DonneesComponent },
  { path: 'cgu', component: CguComponent },
  {
    path: 'assistant',
    loadComponent: () => import('./assistant/assistant').then(m => m.AssistantComponent)
  },
  {
    path: 'premium',
    loadComponent: () => import('./premium/premium').then(m => m.PremiumComponent),
    canActivate: [authGuard]
  },

  // 🔐 Politique de confidentialité (adresse demandée par Google pour l'API Gmail)
  {
    path: 'confidentialite',
    loadComponent: () => import('./confidentialite/confidentialite').then(m => m.ConfidentialiteComponent)
  },

  // 🚗 Lien de suivi en direct envoyé à un proche (sans compte)
  {
    path: 'suivi/:jeton',
    loadComponent: () => import('./suivi-public/suivi-public').then(m => m.SuiviPublicComponent)
  },

  // Fallback
  { path: '**', redirectTo: 'accueil' }
];