import { Component, OnInit, AfterViewInit, ChangeDetectorRef, ElementRef, ViewChildren, QueryList } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Service } from '../service/service'; // adapte le chemin

interface CguSection {
  id: string;
  numero: number;
  titre: string;
  icone: string;
  paragraphes: string[];
  points: string[];
}

@Component({
  selector: 'app-cgu',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './cgu.html',
  styleUrls: ['./cgu.css']
})
export class CguComponent implements OnInit, AfterViewInit {

  @ViewChildren('sectionRef') sectionRefs!: QueryList<ElementRef>;

  recherche = '';
  sectionActive = 'section-1';
  caseAcceptee = false;
  dejaAccepte = false;
  chargementAcceptation = false;
  chargementPdf = false;
  anonymousId = '';

  sections: CguSection[] = [
    {
      id: 'section-1', numero: 1, titre: 'Objet et acceptation', icone: '📄',
      paragraphes: [
        "Covoiturage TN est une plateforme de mise en relation entre conducteurs disposant de places libres et passagers souhaitant effectuer le même trajet. Les présentes conditions générales d'utilisation (CGU) encadrent l'accès et l'usage du site et de l'application.",
        "En créant un compte, en publiant un trajet ou en réservant une place, vous acceptez sans réserve l'intégralité des CGU. Si vous n'acceptez pas ces règles, vous devez cesser d'utiliser la plateforme."
      ],
      points: []
    },
    {
      id: 'section-2', numero: 2, titre: 'Compte utilisateur', icone: '👥',
      paragraphes: [
        "L'inscription est réservée aux personnes majeures. Vous vous engagez à fournir des informations exactes, à jour, et à conserver la confidentialité de vos identifiants."
      ],
      points: [
        'Un seul compte par personne physique.',
        "Le numéro de téléphone et l'email doivent être vérifiables.",
        "Toute usurpation d'identité entraîne la suppression immédiate du compte.",
        'Vous êtes responsable de toute activité effectuée depuis votre compte.'
      ]
    },
    {
      id: 'section-3', numero: 3, titre: 'Trajets et réservations', icone: '🛡️',
      paragraphes: [
        "Le conducteur définit librement l'itinéraire, l'horaire, le nombre de places et la participation aux frais. Le passager réserve une place et reçoit une confirmation lorsque le conducteur accepte la demande.",
        "Une réservation « en attente » n'est pas garantie : elle devient ferme uniquement au statut « confirmée ». Chaque partie doit respecter le lieu et l'heure de rendez-vous convenus."
      ],
      points: [
        "Le conducteur doit disposer d'un permis valide et d'une assurance en cours.",
        'Le véhicule doit être en bon état de fonctionnement et conforme au contrôle technique.',
        "Les bagages autorisés sont indiqués dans l'annonce du trajet."
      ]
    },
    {
      id: 'section-4', numero: 4, titre: 'Participation aux frais et paiement', icone: '💳',
      paragraphes: [
        "Le covoiturage est un partage de frais et non une activité de transport rémunéré. Le montant demandé par le conducteur doit rester proportionné aux coûts réels du trajet (carburant, péage, usure).",
        "Le total affiché sur la réservation correspond au prix par place multiplié par le nombre de places réservées. Aucun frais caché n'est ajouté après confirmation."
      ],
      points: []
    },
    {
      id: 'section-5', numero: 5, titre: 'Annulation et absence', icone: '❌',
      paragraphes: [
        "Passager comme conducteur peuvent annuler depuis l'espace « Mes réservations ». L'autre partie est notifiée immédiatement et le motif est enregistré sur la réservation."
      ],
      points: [
        'Annulation par le passager : la place est remise à disposition sur le trajet.',
        'Annulation par le conducteur : le passager est prévenu et peut rechercher un autre trajet.',
        "Annulation automatique : lorsqu'un trajet n'est pas confirmé avant l'heure de départ.",
        'Les annulations répétées et non justifiées peuvent limiter l\'accès à la plateforme.'
      ]
    },
    {
      id: 'section-6', numero: 6, titre: 'Règles de bonne conduite', icone: '👥',
      paragraphes: [
        "La confiance est au cœur du covoiturage. Tout comportement dangereux, discriminatoire, harcelant ou frauduleux est interdit et peut faire l'objet d'un signalement depuis la fiche du trajet."
      ],
      points: [
        'Respect des horaires et du lieu de rendez-vous.',
        'Interdiction de transporter des marchandises illicites.',
        'Les avis publiés doivent être sincères et liés à un trajet réellement effectué.'
      ]
    },
    {
      id: 'section-7', numero: 7, titre: 'Responsabilité de la plateforme', icone: '🔧',
      paragraphes: [
        "Covoiturage TN agit uniquement comme intermédiaire technique. La plateforme n'est ni conducteur, ni transporteur, et n'est pas partie au contrat de covoiturage conclu entre les membres.",
        "Nous mettons en œuvre des moyens raisonnables pour vérifier les profils et assurer la disponibilité du service, sans pouvoir garantir l'exactitude de toutes les informations publiées par les membres."
      ],
      points: []
    },
    {
      id: 'section-8', numero: 8, titre: 'Modification, résiliation et litiges', icone: '🔧',
      paragraphes: [
        "Les CGU peuvent être modifiées pour suivre l'évolution du service ou de la réglementation. Les membres sont informés des changements substantiels par email ou notification dans l'application.",
        "Vous pouvez supprimer votre compte à tout moment depuis vos paramètres. En cas de litige, une solution amiable est recherchée via notre service support avant toute action judiciaire. Le droit tunisien est applicable."
      ],
      points: []
    }
  ];

  constructor(
    private service: Service,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  get sectionsFiltrees(): CguSection[] {
    if (!this.recherche.trim()) return this.sections;
    const q = this.recherche.toLowerCase();
    return this.sections.filter(s =>
      s.titre.toLowerCase().includes(q) ||
      s.paragraphes.some(p => p.toLowerCase().includes(q)) ||
      s.points.some(p => p.toLowerCase().includes(q))
    );
  }

  ngOnInit(): void {
    this.anonymousId = this.getOrCreateAnonymousId();
    this.chargerStatut();
  }

  ngAfterViewInit(): void {
    this.setupScrollSpy();
  }

  private getOrCreateAnonymousId(): string {
    let id = localStorage.getItem('cookie_anonymous_id'); // réutilise le même id que la page cookies
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('cookie_anonymous_id', id);
    }
    return id;
  }

  private chargerStatut(): void {
    this.service.getStatutCgu(this.anonymousId).subscribe({
      next: (data) => {
        this.dejaAccepte = !!data?.accepte;
        this.caseAcceptee = this.dejaAccepte;
        this.cdr.detectChanges();
      },
      error: () => this.cdr.detectChanges()
    });
  }

  private setupScrollSpy(): void {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            this.sectionActive = entry.target.id;
            this.cdr.detectChanges();
          }
        });
      },
      { rootMargin: '-20% 0px -70% 0px' }
    );
    this.sectionRefs.forEach(ref => observer.observe(ref.nativeElement));
  }

  allerASection(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  retour(): void {
    this.router.navigate(['/']);
  }

  scrollHaut(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  imprimer(): void {
    // 👇 ouverture SYNCHRONE, dans le même tick que le clic → pas bloqué
    const nouvelOnglet = window.open('', '_blank');
  
    this.chargementPdf = true;
    this.service.telechargerCguPdf().subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        if (nouvelOnglet) {
          nouvelOnglet.location.href = url;
        } else {
          // fallback si l'utilisateur a un bloqueur de popup très strict
          window.open(url, '_blank');
        }
        this.chargementPdf = false;
        this.cdr.detectChanges();
      },
      error: () => {
        if (nouvelOnglet) nouvelOnglet.close(); // évite un onglet blanc qui traîne
        this.chargementPdf = false;
        this.cdr.detectChanges();
      }
    });
  }

  validerAcceptation(): void {
    if (!this.caseAcceptee) return;

    this.chargementAcceptation = true;
    this.service.accepterCgu(this.anonymousId).subscribe({
      next: () => {
        this.dejaAccepte = true;
        this.chargementAcceptation = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.chargementAcceptation = false;
        this.cdr.detectChanges();
      }
    });
  }
}