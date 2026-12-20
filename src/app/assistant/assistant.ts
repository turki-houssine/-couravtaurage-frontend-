import { Component, OnInit, OnDestroy, AfterViewChecked, ViewChild, ElementRef, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Service } from '../service/service';
import { AssistantChatResponse } from '../assistant-chat-response';
import fixWebmDurationLib from 'webm-duration-fix';
import { AssistantMessageVM } from '../assistant-message-vm';
import { FormulaireTrajet } from '../formulaire-trajet';
import { FormulaireVehicule } from '../formulaire-vehicule';
import { ConversationVM } from '../conversation-vm';
import { Suggestion } from '../suggestion';
import { ConversationResumeBackend } from '../conversation-resume-backend';
import { MessageBackend } from '../message-backend';
import { Subscription } from 'rxjs';
import { AssistantQuota } from '../assistant-quota';
import { TrajetCarte } from '../trajet-carte';
import { ContenuParse } from '../contenu-parse';

@Component({
  selector: 'app-assistant',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './assistant.html',
  styleUrls: ['./assistant.css']
})
export class AssistantComponent implements OnInit, OnDestroy, AfterViewChecked {

  @ViewChild('zoneMessages') zoneMessagesRef?: ElementRef<HTMLDivElement>;
  @ViewChild('zoneSaisie') zoneSaisieRef?: ElementRef<HTMLTextAreaElement>;

  suggestions: Suggestion[] = [
    { icone: 'search', texte: 'Trouver un trajet Tunis → Sousse demain' },
    { icone: 'users', texte: 'Qui conduit vers Sfax cette semaine ?' },
    { icone: 'seats', texte: 'Réserve-moi 2 places et préviens le conducteur' },
    { icone: 'user', texte: "Écris à un membre de Bizerte pour un retour" },
  ];

  conversations: ConversationVM[] = [];
  conversationActive: ConversationVM | null = null;

  messageSaisi = '';
  enChargement = false;
  // 📱 Historique des conversations ouvert (téléphone)
  historiqueOuvert = false;
  erreur: string | null = null;

  // Quota du jour (messages restants avec Rafik)
  quota: AssistantQuota | null = null;
  private abonnementQuota?: Subscription;

  // Limite de longueur d'un message (doit correspondre à assistant.limit.max-length côté backend)
  readonly LONGUEUR_MAX_MESSAGE = 500;
  readonly TITRE_MAX_LENGTH = 100;

  get quotaEpuise(): boolean {
    return this.quota !== null && this.quota.restants <= 0;
  }

  // ── Menu "⋯" et renommage des conversations ──
  menuOuvert: ConversationVM | null = null;
  conversationEnEdition: ConversationVM | null = null;
  titreEdition = '';

  // ── Fenêtre "limite de messages atteinte" ──
  afficherModalQuota = false;
  tempsRestantReset = '';
  private modalQuotaDejaAffiche = false;
  private timerModalQuota: any = null;

  // ✅ Référence DOM de la fenêtre (déplacée dans <body>) : sert à la retirer
  // proprement quand le composant est détruit, sinon elle reste affichée, bloquée.
  private modalQuotaElement: HTMLElement | null = null;

  get quotaUtilise(): number {
    return this.quota ? Math.max(0, this.quota.limiteParJour - this.quota.restants) : 0;
  }

  get pourcentageQuota(): number {
    if (!this.quota || !this.quota.limiteParJour) return 0;
    return Math.min(100, (this.quotaUtilise / this.quota.limiteParJour) * 100);
  }

  // true pendant le chargement initial de la liste de conversations
  // ou de l'historique d'une conversation existante (distinct de enChargement,
  // qui sert pour l'envoi d'un message)
  chargementInitial = false;

  // ── ÉTAT ENREGISTREMENT VOCAL ──
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private streamAudio: MediaStream | null = null;
  private timerEnregistrement: any = null;

  enregistrementActif = false;
  dureeEnregistrement = 0; // en secondes
  envoiVocalEnCours = false;

  private readonly DUREE_MAX_ENREGISTREMENT = 180; // 3 minutes

  private compteurCleLocale = 0;
  private doitScroller = false;

  constructor(
    private service: Service,
    private cdr: ChangeDetectorRef
  ) {}

  // ══════════════════════════════════════════════
  // ── CYCLE DE VIE ──
  // ══════════════════════════════════════════════

  ngOnInit(): void {
    // markForCheck() (et non detectChanges()) : l'observable peut émettre
    // de façon synchrone pendant le cycle de détection du parent.
    this.abonnementQuota = this.service.quotaAssistant$.subscribe((q) => {
      this.quota = q;

      if (this.quotaEpuise) {
        // Ouvre la fenêtre une seule fois quand la limite vient d'être atteinte
        if (!this.modalQuotaDejaAffiche) {
          this.modalQuotaDejaAffiche = true;
          this.ouvrirModalQuota();
        }
      } else {
        // Quota rechargé (nouveau jour, ou messages bonus achetés) : on réarme
        this.modalQuotaDejaAffiche = false;
        this.fermerModalQuota();
      }
      this.cdr.markForCheck();
    });
    this.service.rafraichirQuotaAssistant();

    // Différé au prochain microtask : évite de modifier `conversations`
    // pendant le cycle de détection en cours (NG0100).
    Promise.resolve().then(() => this.chargerConversationsExistantes());
  }

  ngOnDestroy(): void {
    this.abonnementQuota?.unsubscribe();
    this.stopperTimerModalQuota();
    // ✅ Retire la fenêtre du <body> : Angular ne le fait pas quand le composant entier disparaît
    this.retirerModalDuBody();
    if (this.enregistrementActif) {
      this.annulerEnregistrement();
    }
    this.stopperTimer();
    this.liberationFluxMicro();
  }

  ngAfterViewChecked(): void {
    if (this.doitScroller) {
      this.scrollVersLeBas();
      this.doitScroller = false;
    }
  }

  // Ferme le menu "⋯" quand on clique n'importe où ailleurs
  @HostListener('document:click')
  fermerMenuSurClicExterieur(): void {
    if (this.menuOuvert) {
      this.menuOuvert = null;
      this.cdr.markForCheck();
    }
  }

  // ✅ Quand l'utilisateur revient sur l'onglet (ex : après un achat), on recharge le quota
  @HostListener('window:focus')
  rafraichirQuotaAuRetour(): void {
    this.service.rafraichirQuotaAssistant();
  }

  // ══════════════════════════════════════════════
  // ── CONVERSATIONS : chargement depuis le backend ──
  // ══════════════════════════════════════════════

  // Récupère la liste des conversations de l'utilisateur connecté et rouvre
  // automatiquement la plus récente (avec son historique de messages).
  private chargerConversationsExistantes(): void {
    this.chargementInitial = true;
    this.erreur = null;
    this.cdr.detectChanges();

    this.service.listerConversationsAssistant().subscribe({
      next: (liste: ConversationResumeBackend[]) => {
        if (!liste || liste.length === 0) {
          this.chargementInitial = false;
          this.demarrerNouvelleConversation();
          this.cdr.detectChanges();
          return;
        }

        // Backend trie déjà par ID décroissant (la plus récente en premier)
        this.conversations = liste.map((c) => ({
          id: c.id,
          cleLocale: 'conv-' + c.id,
          titre: c.titre,
          messages: [],
          messagesCharges: false
        }));

        this.chargerMessagesConversation(this.conversations[0]);
        this.cdr.detectChanges();
      },
      error: () => {
        this.chargementInitial = false;
        this.demarrerNouvelleConversation();
        this.cdr.detectChanges();
      }
    });
  }

  // Charge (ou recharge) l'historique complet d'une conversation existante.
  private chargerMessagesConversation(conv: ConversationVM): void {
    if (conv.id == null) {
      // Conversation jamais persistée côté backend : rien à charger.
      this.activerConversation(conv);
      this.cdr.detectChanges();
      return;
    }

    this.conversationActive = conv;
    this.service.setConversationIdAssistant(conv.id);
    this.chargementInitial = true;
    this.erreur = null;

    this.service.obtenirMessagesConversation(conv.id).subscribe({
      next: (messages: MessageBackend[]) => {
        conv.messages = messages.map((m) => {
          // En base, un message vocal est stocké sous la forme "🎤 Message vocal (/api/audio/xxx.webm)".
          // On masque l'URL et on l'affiche comme au moment de l'envoi (icône + "Message vocal").
          const estVocal = !!m.contenu && m.contenu.startsWith('🎤 Message vocal');
          const role = m.role.toLowerCase() as 'user' | 'assistant';
          return {
            role,
            contenu: estVocal ? '🎤 Message vocal' : m.contenu,
            // 👈 AJOUTÉ : liste de trajets affichée en cartes dans l'historique
            contenuParse: role === 'assistant' ? (this.parserTrajets(m.contenu) ?? undefined) : undefined,
            estVocal,
            // Historique rechargé : on neutralise toute action/formulaire, car
            // l'actionId n'existe probablement plus côté serveur (Map en mémoire).
            actionResolue: true,
            formulaireResolu: true
          };
        });
        conv.messagesCharges = true;
        this.chargementInitial = false;
        this.doitScroller = true;
        this.cdr.detectChanges();
      },
      error: () => {
        this.chargementInitial = false;
        this.erreur = "Impossible de charger l'historique de cette conversation.";
        this.cdr.detectChanges();
      }
    });
  }

  private activerConversation(conv: ConversationVM): void {
    this.conversationActive = conv;
    this.service.setConversationIdAssistant(conv.id);
    this.chargementInitial = false;
    this.doitScroller = true;
  }

  // ── Conversations (actions utilisateur) ──

  demarrerNouvelleConversation(): void {
    if (this.enregistrementActif) {
      this.annulerEnregistrement();
    }

    const conv: ConversationVM = {
      id: null,
      cleLocale: 'temp-' + (++this.compteurCleLocale),
      titre: 'Nouvelle conversation',
      messages: [],
      messagesCharges: true
    };
    this.conversations.unshift(conv);
    this.conversationActive = conv;
    this.messageSaisi = '';
    this.erreur = null;
    this.menuOuvert = null;
    this.conversationEnEdition = null;
    this.service.setConversationIdAssistant(null);
    this.service.reinitialiserConversationAssistant();
    this.cdr.markForCheck();
  }

  selectionnerConversation(conv: ConversationVM): void {
    if (conv === this.conversationActive) return;

    if (this.enregistrementActif) {
      this.annulerEnregistrement();
    }

    this.erreur = null;
    this.menuOuvert = null;

    // Messages pas encore chargés (cliquée depuis la sidebar) : on les récupère.
    if (conv.id != null && !conv.messagesCharges) {
      this.chargerMessagesConversation(conv);
    } else {
      this.conversationActive = conv;
      this.service.setConversationIdAssistant(conv.id);
      this.doitScroller = true;
    }
    this.cdr.markForCheck();
  }

  trackByConversation(index: number, conv: ConversationVM): string {
    return conv.cleLocale;
  }

  // ══════════════════════════════════════════════
  // ── MENU "⋯" : RENOMMER / SUPPRIMER UNE CONVERSATION ──
  // ══════════════════════════════════════════════

  basculerMenu(conv: ConversationVM, event: Event): void {
    event.stopPropagation();
    this.menuOuvert = this.menuOuvert === conv ? null : conv;
    this.cdr.markForCheck();
  }

  commencerRenommage(conv: ConversationVM, event: Event): void {
    event.stopPropagation();
    this.menuOuvert = null;
    this.conversationEnEdition = conv;
    this.titreEdition = conv.titre;
    this.cdr.markForCheck();
  }

  annulerRenommage(): void {
    this.conversationEnEdition = null;
    this.titreEdition = '';
    this.cdr.markForCheck();
  }

  validerRenommage(conv: ConversationVM): void {
    // Garde-fou : Entrée puis blur déclenchent tous deux cette méthode.
    if (this.conversationEnEdition !== conv) return;

    const nouveauTitre = this.titreEdition.trim().substring(0, this.TITRE_MAX_LENGTH);
    this.conversationEnEdition = null;
    this.titreEdition = '';

    if (!nouveauTitre || nouveauTitre === conv.titre) {
      this.cdr.markForCheck();
      return;
    }

    // Conversation pas encore enregistrée côté backend : changement local seulement.
    if (conv.id == null) {
      conv.titre = nouveauTitre;
      this.cdr.markForCheck();
      return;
    }

    const ancienTitre = conv.titre;
    conv.titre = nouveauTitre; // affichage immédiat

    this.service.renommerConversationAssistant(conv.id, nouveauTitre).subscribe({
      next: () => this.cdr.detectChanges(),
      error: (err) => {
        conv.titre = ancienTitre;
        this.erreur = err?.error?.erreur || 'Impossible de renommer la conversation.';
        this.cdr.detectChanges();
      }
    });
  }

  supprimerConversation(conv: ConversationVM, event: Event): void {
    event.stopPropagation();
    this.menuOuvert = null;

    if (!window.confirm('Supprimer définitivement cette conversation ?')) {
      return;
    }

    // Conversation locale jamais enregistrée : suppression locale uniquement.
    if (conv.id == null) {
      this.retirerConversationLocale(conv);
      return;
    }

    this.service.supprimerConversationAssistant(conv.id).subscribe({
      next: () => {
        this.retirerConversationLocale(conv);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.erreur = err?.error?.erreur || 'Impossible de supprimer la conversation.';
        this.cdr.detectChanges();
      }
    });
  }

  private retirerConversationLocale(conv: ConversationVM): void {
    const etaitActive = conv === this.conversationActive;
    this.conversations = this.conversations.filter((c) => c !== conv);

    if (etaitActive) {
      if (this.conversations.length > 0) {
        this.conversationActive = null;
        this.selectionnerConversation(this.conversations[0]);
      } else {
        this.conversationActive = null;
        this.demarrerNouvelleConversation();
      }
    }
    this.cdr.markForCheck();
  }

  // ══════════════════════════════════════════════
  // ── ENVOI DE MESSAGE TEXTE ──
  // ══════════════════════════════════════════════

  envoyerSuggestion(texte: string): void {
    this.messageSaisi = texte;
    this.envoyerMessage();
  }

  envoyerMessage(): void {
    const texte = this.messageSaisi.trim();
    if (this.quotaEpuise) {
      this.ouvrirModalQuota();
      return;
    }
    if (!texte || this.enChargement || !this.conversationActive) {
      return;
    }

    if (texte.length > this.LONGUEUR_MAX_MESSAGE) {
      this.erreur = `Ton message est trop long (maximum ${this.LONGUEUR_MAX_MESSAGE} caractères).`;
      return;
    }

    const conv = this.conversationActive;

    conv.messages.push({ role: 'user', contenu: texte });
    if (conv.messages.length === 1) {
      conv.titre = texte.length > 40 ? texte.substring(0, 40) + '…' : texte;
    }

    this.messageSaisi = '';
    this.enChargement = true;
    this.erreur = null;
    this.doitScroller = true;

    this.service.envoyerMessageAssistant(texte, conv.id).subscribe({
      next: (reponse) => {
        this.traiterReponse(conv, reponse);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.traiterErreur(conv, err);
        this.cdr.detectChanges();
      }
    });
  }

  onEntreeTouche(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.envoyerMessage();
    }
  }

  // ══════════════════════════════════════════════
  // ── ENREGISTREMENT & ENVOI DE MESSAGE VOCAL ──
  // ══════════════════════════════════════════════

  async demarrerEnregistrement(): Promise<void> {
    if (this.enregistrementActif || this.enChargement || !this.conversationActive || this.quotaEpuise) return;

    try {
      this.streamAudio = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      this.erreur = "Impossible d'accéder au microphone. Vérifiez les autorisations du navigateur.";
      this.cdr.detectChanges();
      return;
    }

    this.audioChunks = [];
    this.dureeEnregistrement = 0;
    this.erreur = null;

    const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
    this.mediaRecorder = mimeType
      ? new MediaRecorder(this.streamAudio, { mimeType })
      : new MediaRecorder(this.streamAudio);

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.audioChunks.push(e.data);
    };

    this.mediaRecorder.start();
    this.enregistrementActif = true;

    this.timerEnregistrement = setInterval(() => {
      this.dureeEnregistrement++;
      this.cdr.detectChanges();
      if (this.dureeEnregistrement >= this.DUREE_MAX_ENREGISTREMENT) {
        this.arreterEtEnvoyer();
      }
    }, 1000);

    this.cdr.detectChanges();
  }

  annulerEnregistrement(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.onstop = null;
      this.mediaRecorder.stop();
    }
    this.liberationFluxMicro();
    this.stopperTimer();
    this.enregistrementActif = false;
    this.audioChunks = [];
    this.dureeEnregistrement = 0;
    this.cdr.markForCheck();
  }

  arreterEtEnvoyer(): void {
    if (!this.mediaRecorder || !this.enregistrementActif) return;

    const dureeFinale = this.dureeEnregistrement;

    if (dureeFinale < 1) {
      this.annulerEnregistrement();
      return;
    }

    this.mediaRecorder.onstop = async () => {
      const rawBlob = new Blob(this.audioChunks, {
        type: this.mediaRecorder?.mimeType || 'audio/webm'
      });

      const audioBlob = await this.fixWebmDuration(rawBlob);

      this.liberationFluxMicro();
      this.envoyerMessageVocalAuAssistant(audioBlob);
      this.cdr.detectChanges();
    };

    this.mediaRecorder.stop();
    this.stopperTimer();
    this.enregistrementActif = false;
    this.cdr.markForCheck();
  }

  private liberationFluxMicro(): void {
    if (this.streamAudio) {
      this.streamAudio.getTracks().forEach(track => track.stop());
      this.streamAudio = null;
    }
  }

  private stopperTimer(): void {
    if (this.timerEnregistrement) {
      clearInterval(this.timerEnregistrement);
      this.timerEnregistrement = null;
    }
  }

  private async fixWebmDuration(blob: Blob): Promise<Blob> {
    try {
      return await fixWebmDurationLib(blob);
    } catch (err) {
      console.error('Erreur lors de la correction de la durée du blob audio:', err);
      return blob;
    }
  }

  private envoyerMessageVocalAuAssistant(audio: Blob): void {
    const conv = this.conversationActive;
    if (!conv) {
      this.finaliserEnvoiVocal();
      return;
    }

    conv.messages.push({ role: 'user', contenu: '🎤 Message vocal', estVocal: true });
    if (conv.messages.length === 1) {
      conv.titre = 'Message vocal';
    }

    this.envoiVocalEnCours = true;
    this.enChargement = true;
    this.erreur = null;
    this.doitScroller = true;

    this.service.envoyerMessageVocalAssistant(audio, conv.id).subscribe({
      next: (reponse) => {
        this.traiterReponse(conv, reponse);
        this.finaliserEnvoiVocal();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.traiterErreur(conv, err);
        this.finaliserEnvoiVocal();
        this.cdr.detectChanges();
      }
    });
  }

  private finaliserEnvoiVocal(): void {
    this.envoiVocalEnCours = false;
    this.audioChunks = [];
    this.dureeEnregistrement = 0;
  }

  formatDuree(secondes: number): string {
    const m = Math.floor(secondes / 60);
    const s = secondes % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  // ══════════════════════════════════════════════
  // ── CONFIRMATION D'UNE ACTION SENSIBLE ──
  // ══════════════════════════════════════════════

  confirmerAction(message: AssistantMessageVM, confirmer: boolean): void {
    const conv = this.conversationActive;
    if (!conv || !conv.id || !message.actionId || this.enChargement || message.actionResolue) {
      return;
    }

    message.actionResolue = true;
    message.actionConfirmee = confirmer;
    this.enChargement = true;
    this.erreur = null;
    this.doitScroller = true;

    this.service.confirmerActionAssistant(conv.id, message.actionId, confirmer).subscribe({
      next: (reponse) => {
        this.traiterReponse(conv, reponse);
        this.cdr.detectChanges();
      },
      error: (err) => {
        // Le backend a refusé (ex : action expirée après 10 minutes) :
        // on n'affiche pas "Action confirmée" dans ce cas.
        message.actionConfirmee = false;
        this.traiterErreur(conv, err);
        this.cdr.detectChanges();
      }
    });
  }

  // ══════════════════════════════════════════════
  // ── FORMULAIRE INLINE : CRÉATION / MODIFICATION DE TRAJET ──
  // ══════════════════════════════════════════════

  private initFormulaireTrajet(donnees: { [key: string]: any } | undefined): FormulaireTrajet {
    return {
      trajetId: donnees?.['trajetId'] ?? null,
      villeDepart: donnees?.['villeDepart'] ?? '',
      villeArrivee: donnees?.['villeArrivee'] ?? '',
      dateDepart: this.versDatetimeLocal(donnees?.['dateDepart']),
      prixParPlace: donnees?.['prixParPlace'] ?? null,
      placesDisponibles: donnees?.['placesDisponibles'] ?? null,
      description: donnees?.['description'] ?? ''
    };
  }

  // "2026-08-25T14:00:00" → "2026-08-25T14:00" (format <input type="datetime-local">)
  private versDatetimeLocal(valeur: any): string {
    if (!valeur) return '';
    const s = String(valeur);
    return s.length >= 16 ? s.substring(0, 16) : s;
  }

  soumettreFormulaireTrajet(message: AssistantMessageVM): void {
    const conv = this.conversationActive;
    const donnees = message.donneesTrajet;
    if (!conv || !donnees || message.formulaireEnvoi || message.formulaireResolu) return;

    if (!donnees.villeDepart.trim() || !donnees.villeArrivee.trim() || !donnees.dateDepart
        || !donnees.prixParPlace || !donnees.placesDisponibles) {
      message.formulaireErreur = 'Merci de remplir tous les champs obligatoires.';
      return;
    }

    const utilisateur = this.service.getUtilisateurConnecte();
    if (!utilisateur?.id) {
      message.formulaireErreur = "Impossible d'identifier l'utilisateur connecté.";
      return;
    }

    message.formulaireEnvoi = true;
    message.formulaireErreur = null;
    const enModification = !!donnees.trajetId;

    // Géocodage des deux villes en Tunisie
    this.service.geocoderVille(donnees.villeDepart).subscribe({
      next: (resultatsDepart) => {
        if (!resultatsDepart?.length) {
          message.formulaireErreur = `Ville de départ "${donnees.villeDepart}" introuvable.`;
          message.formulaireEnvoi = false;
          this.cdr.detectChanges();
          return;
        }

        this.service.geocoderVille(donnees.villeArrivee).subscribe({
          next: (resultatsArrivee) => {
            if (!resultatsArrivee?.length) {
              message.formulaireErreur = `Ville d'arrivée "${donnees.villeArrivee}" introuvable.`;
              message.formulaireEnvoi = false;
              this.cdr.detectChanges();
              return;
            }

            const [lngDepart, latDepart] = resultatsDepart[0].center;
            const [lngArrivee, latArrivee] = resultatsArrivee[0].center;

            const trajetRequest: any = {
              villeDepart: donnees.villeDepart,
              latDepart,
              lngDepart,
              villeArrivee: donnees.villeArrivee,
              latArrivee,
              lngArrivee,
              dateDepart: donnees.dateDepart,
              prixParPlace: donnees.prixParPlace,
              placesDisponibles: donnees.placesDisponibles,
              description: donnees.description,
              conducteurId: utilisateur.id
            };

            const requete$ = enModification
              ? this.service.modifierTrajet(donnees.trajetId as number, trajetRequest)
              : this.service.creerTrajet(trajetRequest);

            requete$.subscribe({
              next: () => {
                message.formulaireEnvoi = false;
                message.formulaireResolu = true;
                conv.messages.push({
                  role: 'assistant',
                  contenu: enModification
                    ? `✅ Trajet mis à jour : ${donnees.villeDepart} → ${donnees.villeArrivee}.`
                    : `✅ Trajet créé : ${donnees.villeDepart} → ${donnees.villeArrivee}.`
                });
                this.doitScroller = true;
                this.cdr.detectChanges();
              },
              error: (err) => {
                message.formulaireErreur = err?.error?.erreur ||
                  (enModification ? 'Échec de la mise à jour du trajet.' : 'Échec de la création du trajet.');
                message.formulaireEnvoi = false;
                this.cdr.detectChanges();
              }
            });
          },
          error: () => {
            message.formulaireErreur = "Erreur de géocodage de la ville d'arrivée.";
            message.formulaireEnvoi = false;
            this.cdr.detectChanges();
          }
        });
      },
      error: () => {
        message.formulaireErreur = 'Erreur de géocodage de la ville de départ.';
        message.formulaireEnvoi = false;
        this.cdr.detectChanges();
      }
    });
  }

  annulerFormulaireTrajet(message: AssistantMessageVM): void {
    message.formulaireResolu = true;
    const conv = this.conversationActive;
    if (conv) {
      const enModification = !!message.donneesTrajet?.trajetId;
      conv.messages.push({
        role: 'assistant',
        contenu: enModification ? '❌ Modification de trajet annulée.' : '❌ Création de trajet annulée.'
      });
      this.doitScroller = true;
    }
    this.cdr.markForCheck();
  }

  // Disponible uniquement en mode modification (donneesTrajet.trajetId renseigné).
  supprimerTrajetDepuisFormulaire(message: AssistantMessageVM): void {
    const conv = this.conversationActive;
    const donnees = message.donneesTrajet;
    if (!conv || !donnees?.trajetId || message.formulaireEnvoi || message.formulaireResolu) return;

    if (!window.confirm('Confirmer la suppression définitive de ce trajet ?')) {
      return;
    }

    message.formulaireEnvoi = true;
    message.formulaireErreur = null;

    this.service.supprimerTrajet(donnees.trajetId).subscribe({
      next: () => {
        message.formulaireEnvoi = false;
        message.formulaireResolu = true;
        conv.messages.push({
          role: 'assistant',
          contenu: `🗑️ Trajet supprimé : ${donnees.villeDepart} → ${donnees.villeArrivee}.`
        });
        this.doitScroller = true;
        this.cdr.detectChanges();
      },
      error: (err) => {
        message.formulaireErreur = err?.error?.erreur || 'Échec de la suppression du trajet.';
        message.formulaireEnvoi = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ══════════════════════════════════════════════
  // ── FORMULAIRE INLINE : AJOUT / MODIFICATION DE VÉHICULE ──
  // ══════════════════════════════════════════════

  private initFormulaireVehicule(donnees: { [key: string]: any } | undefined): FormulaireVehicule {
    return {
      vehiculeId: donnees?.['vehiculeId'] ?? null,
      marque: donnees?.['marque'] ?? '',
      modele: donnees?.['modele'] ?? '',
      couleur: donnees?.['couleur'] ?? '',
      immatriculation: donnees?.['immatriculation'] ?? '',
      nombrePlaces: donnees?.['nombrePlaces'] ?? null
    };
  }

  soumettreFormulaireVehicule(message: AssistantMessageVM): void {
    const conv = this.conversationActive;
    const donnees = message.donneesVehicule;
    if (!conv || !donnees || message.formulaireEnvoi || message.formulaireResolu) return;

    if (!donnees.marque.trim() || !donnees.modele.trim() || !donnees.couleur.trim()
        || !donnees.immatriculation.trim() || !donnees.nombrePlaces) {
      message.formulaireErreur = 'Merci de remplir tous les champs obligatoires.';
      return;
    }

    const utilisateur = this.service.getUtilisateurConnecte();
    if (!utilisateur?.id) {
      message.formulaireErreur = "Impossible d'identifier l'utilisateur connecté.";
      return;
    }

    message.formulaireEnvoi = true;
    message.formulaireErreur = null;
    const enModification = !!donnees.vehiculeId;

    const vehiculeRequest: any = {
      marque: donnees.marque,
      modele: donnees.modele,
      couleur: donnees.couleur,
      immatriculation: donnees.immatriculation,
      nombrePlaces: donnees.nombrePlaces,
      proprietaireId: utilisateur.id
    };

    const requete$ = enModification
      ? this.service.modifierVehicule(donnees.vehiculeId as number, vehiculeRequest)
      : this.service.creerVehicule(vehiculeRequest);

    requete$.subscribe({
      next: () => {
        message.formulaireEnvoi = false;
        message.formulaireResolu = true;
        conv.messages.push({
          role: 'assistant',
          contenu: enModification
            ? `✅ Véhicule mis à jour : ${donnees.marque} ${donnees.modele}.`
            : `✅ Véhicule ajouté : ${donnees.marque} ${donnees.modele}.`
        });
        this.doitScroller = true;
        this.cdr.detectChanges();
      },
      error: (err) => {
        message.formulaireErreur = err?.error?.erreur ||
          (enModification ? 'Échec de la mise à jour du véhicule.' : "Échec de l'ajout du véhicule.");
        message.formulaireEnvoi = false;
        this.cdr.detectChanges();
      }
    });
  }

  annulerFormulaireVehicule(message: AssistantMessageVM): void {
    message.formulaireResolu = true;
    const conv = this.conversationActive;
    if (conv) {
      const enModification = !!message.donneesVehicule?.vehiculeId;
      conv.messages.push({
        role: 'assistant',
        contenu: enModification ? '❌ Modification de véhicule annulée.' : '❌ Ajout de véhicule annulé.'
      });
      this.doitScroller = true;
    }
    this.cdr.markForCheck();
  }

  // Disponible uniquement en mode modification (donneesVehicule.vehiculeId renseigné).
  supprimerVehiculeDepuisFormulaire(message: AssistantMessageVM): void {
    const conv = this.conversationActive;
    const donnees = message.donneesVehicule;
    if (!conv || !donnees?.vehiculeId || message.formulaireEnvoi || message.formulaireResolu) return;

    if (!window.confirm('Confirmer la suppression définitive de ce véhicule ?')) {
      return;
    }

    message.formulaireEnvoi = true;
    message.formulaireErreur = null;

    this.service.supprimerVehicule(donnees.vehiculeId).subscribe({
      next: () => {
        message.formulaireEnvoi = false;
        message.formulaireResolu = true;
        conv.messages.push({
          role: 'assistant',
          contenu: `🗑️ Véhicule supprimé : ${donnees.marque} ${donnees.modele}.`
        });
        this.doitScroller = true;
        this.cdr.detectChanges();
      },
      error: (err) => {
        message.formulaireErreur = err?.error?.erreur || 'Échec de la suppression du véhicule.';
        message.formulaireEnvoi = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ══════════════════════════════════════════════
  // ── FENÊTRE : LIMITE DE MESSAGES ATTEINTE ──
  // ══════════════════════════════════════════════

  ouvrirModalQuota(): void {
    this.tempsRestantReset = this.calculerTempsAvantMinuit();
    this.afficherModalQuota = true;
    this.stopperTimerModalQuota();
    this.timerModalQuota = setInterval(() => {
      this.tempsRestantReset = this.calculerTempsAvantMinuit();
      this.cdr.markForCheck();
    }, 30000);
    this.cdr.markForCheck();
  }

  fermerModalQuota(): void {
    this.afficherModalQuota = false;
    this.stopperTimerModalQuota();
    this.cdr.markForCheck();
  }

  private stopperTimerModalQuota(): void {
    if (this.timerModalQuota) {
      clearInterval(this.timerModalQuota);
      this.timerModalQuota = null;
    }
  }

  // Temps restant jusqu'à minuit (heure locale du navigateur)
  private calculerTempsAvantMinuit(): string {
    const maintenant = new Date();
    const minuit = new Date(maintenant);
    minuit.setHours(24, 0, 0, 0);
    const totalMin = Math.max(1, Math.ceil((minuit.getTime() - maintenant.getTime()) / 60000));
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return h > 0 ? `${h} h ${m.toString().padStart(2, '0')} min` : `${m} min`;
  }

  // ══════════════════════════════════════════════
  // ── TRAITEMENT DES RÉPONSES ──
  // ══════════════════════════════════════════════

  // 👈 AJOUTÉ : transforme une réponse texte "liste de trajets" en données pour les cartes.
  // Retourne null si le texte ne contient aucun trajet (affichage texte normal).
  private parserTrajets(contenu: string): ContenuParse | null {
    if (!contenu) return null;
    const reTitre = /^\s*\d+\.\s*(.+?)\s*(?:➜|➡️|➡|→|->)\s*(.+?)\s+avec\s+(.+?)\s*$/i;
    const reDetail = /^\s*-?\s*(Date|Prix|Places?\s+disponibles?)\s*:\s*(.+?)\s*$/i;

    const intro: string[] = [];
    const outro: string[] = [];
    const trajets: TrajetCarte[] = [];
    let courant: TrajetCarte | null = null;

    for (const brut of contenu.split('\n')) {
      const ligne = brut.replace(/\*\*/g, '').trimEnd();
      if (!ligne.trim()) continue;

      const t = reTitre.exec(ligne);
      if (t) {
        courant = { depart: t[1].trim(), arrivee: t[2].trim(), conducteur: t[3].trim() };
        trajets.push(courant);
        continue;
      }

      const d = reDetail.exec(ligne);
      if (d && courant) {
        const cle = d[1].toLowerCase();
        if (cle.startsWith('date')) courant.date = d[2];
        else if (cle.startsWith('prix')) courant.prix = d[2];
        else courant.places = d[2];
        continue;
      }

      (trajets.length ? outro : intro).push(ligne.trim());
    }

    return trajets.length
      ? { intro: intro.join(' '), trajets, outro: outro.join(' ') }
      : null;
  }

  private traiterReponse(conv: ConversationVM, reponse: AssistantChatResponse): void {
    // On ne remplace l'id que si la réponse en contient un
    // (un message refusé par une limite peut revenir sans id)
    if (reponse.conversationId != null && conv.id !== reponse.conversationId) {
      conv.id = reponse.conversationId;
      conv.cleLocale = 'conv-' + reponse.conversationId;
      conv.messagesCharges = true;
      this.service.setConversationIdAssistant(conv.id);
    }

    const nouveauMessage: AssistantMessageVM = {
      role: 'assistant',
      contenu: reponse.reponse,
      contenuParse: this.parserTrajets(reponse.reponse) ?? undefined, // 👈 AJOUTÉ
      type: reponse.type,
      actionId: reponse.actionId,
      actionApercu: reponse.actionApercu
    };

    if (reponse.type === 'FORMULAIRE_REQUIS') {
      nouveauMessage.formulaire = reponse.formulaire;
      if (reponse.formulaire === 'TRAJET') {
        nouveauMessage.donneesTrajet = this.initFormulaireTrajet(reponse.donneesFormulaire);
      } else if (reponse.formulaire === 'VEHICULE') {
        nouveauMessage.donneesVehicule = this.initFormulaireVehicule(reponse.donneesFormulaire);
      }
    }

    conv.messages.push(nouveauMessage);

    // 👈 AJOUTÉ : l'IA a peut-être créé/modifié un trajet → on prévient la carte interactive
    if (reponse.type !== 'CONFIRMATION_REQUIRED' && reponse.type !== 'FORMULAIRE_REQUIS') {
      this.service.notifierTrajetsModifies();
    }

    this.enChargement = false;
    this.doitScroller = true;
  }

  private traiterErreur(conv: ConversationVM, err: any): void {
    this.enChargement = false;
    this.erreur = err?.error?.erreur || 'Une erreur est survenue. Réessaie dans un instant.';
  }

  // ══════════════════════════════════════════════
  // ── AFFICHAGE / NAVIGATION ──
  // ══════════════════════════════════════════════

  apercuEntries(apercu: { [key: string]: any } | undefined): { cle: string; valeur: any }[] {
    if (!apercu) return [];
    return Object.entries(apercu).map(([cle, valeur]) => ({ cle, valeur }));
  }

  retourAccueil(): void {
    this.service.setActiveView('accueil');
  }

  deconnexion(): void {
    this.service.deconnexionForcee();
  }

  private scrollVersLeBas(): void {
    const el = this.zoneMessagesRef?.nativeElement;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }

  // La fenêtre est déplacée dans <body> pour passer au-dessus de toute la mise en page.
  // ✅ On garde la référence pour pouvoir la retirer nous-mêmes à la destruction du composant.
  @ViewChild('modalQuotaFond')
  set modalQuotaFond(el: ElementRef<HTMLElement> | undefined) {
    if (el) {
      this.modalQuotaElement = el.nativeElement;
      document.body.appendChild(el.nativeElement);
    } else {
      this.retirerModalDuBody();
    }
  }

  private retirerModalDuBody(): void {
    if (this.modalQuotaElement) {
      this.modalQuotaElement.remove();
      this.modalQuotaElement = null;
    }
  }

  passerAuPremium(): void {
    this.fermerModalQuota();
    // Retire tout de suite la fenêtre du <body> : le changement de vue juste après
    // détruit ce composant avant qu'Angular ait eu le temps de la retirer lui-même.
    this.retirerModalDuBody();
    this.service.showPremium();
  }
}