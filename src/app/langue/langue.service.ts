import { Injectable, signal } from '@angular/core';

export type Langue = 'fr' | 'ar';

/**
 * 🌍 Langue de l'interface (français / arabe).
 * L'arabe passe la page en lecture de droite à gauche (dir="rtl").
 */
@Injectable({ providedIn: 'root' })
export class LangueService {
  readonly langue = signal<Langue>(this.lireLangue());

  constructor() {
    this.appliquer(this.langue());
  }

  changer(l: Langue): void {
    this.langue.set(l);
    try {
      localStorage.setItem('langue', l);
    } catch {
      /* rien */
    }
    this.appliquer(l);
  }

  basculer(): void {
    this.changer(this.langue() === 'fr' ? 'ar' : 'fr');
  }

  /** Texte traduit ; si la traduction manque, on garde le français. */
  t(cle: string): string {
    const l = this.langue();
    return TEXTES[cle]?.[l] ?? TEXTES[cle]?.fr ?? cle;
  }

  private lireLangue(): Langue {
    try {
      return localStorage.getItem('langue') === 'ar' ? 'ar' : 'fr';
    } catch {
      return 'fr';
    }
  }

  private appliquer(l: Langue): void {
    const html = document.documentElement;
    html.lang = l;
    html.dir = l === 'ar' ? 'rtl' : 'ltr';
  }
}

const TEXTES: Record<string, { fr: string; ar: string }> = {
  // Menu
  'menu.navigation': { fr: 'Navigation', ar: 'التنقل' },
  'menu.accueil': { fr: 'Accueil', ar: 'الرئيسية' },
  'menu.rechercher': { fr: 'Rechercher un trajet', ar: 'البحث عن رحلة' },
  'menu.carte': { fr: 'Carte interactive', ar: 'الخريطة التفاعلية' },
  'menu.assistant': { fr: 'Assistant IA', ar: 'المساعد الذكي' },
  'menu.social': { fr: 'Social', ar: 'التواصل' },
  'menu.amis': { fr: 'Amis', ar: 'الأصدقاء' },
  'menu.messages': { fr: 'Messages', ar: 'الرسائل' },
  'menu.notifications': { fr: 'Notifications', ar: 'الإشعارات' },
  'menu.compte': { fr: 'Mon compte', ar: 'حسابي' },
  'menu.profil': { fr: 'Mon profil', ar: 'ملفي الشخصي' },
  'menu.trajets': { fr: 'Mes trajets', ar: 'رحلاتي' },
  'menu.reservations': { fr: 'Mes réservations', ar: 'حجوزاتي' },
  'menu.panier': { fr: 'Panier', ar: 'السلة' },
  'menu.admin': { fr: 'Admin', ar: 'الإدارة' },
  'menu.statistiques': { fr: 'Statistiques', ar: 'الإحصائيات' },
  'menu.deconnexion': { fr: 'Déconnexion', ar: 'تسجيل الخروج' },
  'menu.connexion': { fr: 'Connexion', ar: 'تسجيل الدخول' },
  'menu.langue': { fr: 'العربية', ar: 'Français' },

  // Barre d'onglets
  'onglet.accueil': { fr: 'Accueil', ar: 'الرئيسية' },
  'onglet.rechercher': { fr: 'Rechercher', ar: 'بحث' },
  'onglet.publier': { fr: 'Publier', ar: 'نشر' },
  'onglet.messages': { fr: 'Messages', ar: 'الرسائل' },
  'onglet.profil': { fr: 'Profil', ar: 'حسابي' },

  // Accueil
  'accueil.tag': { fr: 'TUNISIE · 24 GOUVERNORATS', ar: 'تونس · 24 ولاية' },
  'accueil.titre1': { fr: 'Partagez la route,', ar: 'شارك الطريق،' },
  'accueil.titre2': { fr: 'pas la facture.', ar: 'وقسّم المصاريف.' },
  'accueil.sousTitre': {
    fr: "Réservez une place auprès d'un conducteur vérifié, ou publiez votre trajet et remplissez votre voiture en quelques secondes.",
    ar: 'احجز مقعدك مع سائق موثوق، أو انشر رحلتك واملأ سيارتك في ثوانٍ.',
  },
  'accueil.depart': { fr: "D'où partez-vous ?", ar: 'من أين تنطلق؟' },
  'accueil.arrivee': { fr: 'Où allez-vous ?', ar: 'إلى أين تذهب؟' },
  'accueil.rechercher': { fr: 'Rechercher', ar: 'ابحث' },
  'accueil.recentes': { fr: '🕘 Récemment :', ar: '🕘 مؤخرًا:' },
  'accueil.prochains': { fr: 'Prochains trajets', ar: 'الرحلات القادمة' },
  'accueil.toutVoir': { fr: 'Tout voir', ar: 'عرض الكل' },
};
