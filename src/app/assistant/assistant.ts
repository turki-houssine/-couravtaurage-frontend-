import { Component, OnInit, OnDestroy, AfterViewChecked, ViewChild, ElementRef, ChangeDetectorRef } from '@angular/core';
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
  erreur: string | null = null;

  // true pendant le chargement initial de la liste de conversations
  // ou de l'historique d'une conversation existante (distinct de enChargement,
  // qui sert pour l'envoi d'un message)
  chargementInitial = false;

  // ── ÉTAT ENREGISTREMENT VOCAL (repris du pattern Messenger) ──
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

  ngOnInit(): void {
    this.chargerConversationsExistantes();
  }

  ngOnDestroy(): void {
    if (this.enregistrementActif) {
      this.annulerEnregistrement();
    }
  }

  ngAfterViewChecked(): void {
    if (this.doitScroller) {
      this.scrollVersLeBas();
      this.doitScroller = false;
    }
  }

  // ══════════════════════════════════════════════
  // ── CONVERSATIONS : chargement depuis le backend ──
  // ══════════════════════════════════════════════

  // Récupère la liste des conversations de l'utilisateur connecté et rouvre
  // automatiquement la plus récente (avec son historique de messages).
  private chargerConversationsExistantes(): void {
    this.chargementInitial = true;
    this.erreur = null;

    this.service.listerConversationsAssistant().subscribe({
      next: (liste: ConversationResumeBackend[]) => {
        if (!liste || liste.length === 0) {
          this.chargementInitial = false;
          this.demarrerNouvelleConversation();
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

        const derniere = this.conversations[0];
        this.chargerMessagesConversation(derniere);
      },
      error: () => {
        this.chargementInitial = false;
        this.demarrerNouvelleConversation();
      }
    });
  }

  // Charge (ou recharge) l'historique complet d'une conversation existante.
  private chargerMessagesConversation(conv: ConversationVM): void {
    if (conv.id == null) {
      // Conversation encore jamais persistée côté backend (aucun message envoyé) :
      // rien à charger, on l'active directement.
      this.activerConversation(conv);
      return;
    }

    this.conversationActive = conv;
    this.service.setConversationIdAssistant(conv.id);
    this.chargementInitial = true;
    this.erreur = null;

    this.service.obtenirMessagesConversation(conv.id).subscribe({
      next: (messages: MessageBackend[]) => {
        conv.messages = messages.map((m) => ({
          role: m.role.toLowerCase() as 'user' | 'assistant',
          contenu: m.contenu,
          // Historique rechargé : on neutralise toute action/formulaire pour ne
          // pas réafficher des boutons actifs liés à un actionId qui n'existe
          // probablement plus côté serveur (pendingActions est une Map en mémoire).
          actionResolue: true,
          formulaireResolu: true
        }));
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
    this.service.setConversationIdAssistant(null);
    this.service.reinitialiserConversationAssistant();
  }

  selectionnerConversation(conv: ConversationVM): void {
    if (conv === this.conversationActive) return;

    if (this.enregistrementActif) {
      this.annulerEnregistrement();
    }

    this.erreur = null;

    // Si les messages de cette conversation n'ont pas encore été chargés
    // (cliquée depuis la sidebar sans avoir été ouverte auparavant), on les récupère.
    if (conv.id != null && !conv.messagesCharges) {
      this.chargerMessagesConversation(conv);
    } else {
      this.conversationActive = conv;
      this.service.setConversationIdAssistant(conv.id);
      this.doitScroller = true;
    }
  }

  trackByConversation(index: number, conv: ConversationVM): string {
    return conv.cleLocale;
  }

  // ── Envoi de message texte ──

  envoyerSuggestion(texte: string): void {
    this.messageSaisi = texte;
    this.envoyerMessage();
  }

  envoyerMessage(): void {
    const texte = this.messageSaisi.trim();
    if (!texte || this.enChargement || !this.conversationActive) {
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
    if (this.enregistrementActif || this.enChargement || !this.conversationActive) return;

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
    this.cdr.detectChanges();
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
    this.cdr.detectChanges();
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
    this.cdr.detectChanges();
  }

  formatDuree(secondes: number): string {
    const m = Math.floor(secondes / 60);
    const s = secondes % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  // ── Confirmation d'une action sensible (réservation, message, etc.) ──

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

  // Convertit une date backend (ex: "2026-08-25T14:00:00") au format attendu
  // par un <input type="datetime-local"> (ex: "2026-08-25T14:00").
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

    // Géocodage des deux villes en Tunisie (même logique que la recherche de trajet)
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
  }

  // Supprime le trajet directement depuis le formulaire de modification (uniquement
  // disponible quand donneesTrajet.trajetId est renseigné, donc en mode modification).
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
          (enModification ? "Échec de la mise à jour du véhicule." : "Échec de l'ajout du véhicule.");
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
  }

  // Supprime le véhicule directement depuis le formulaire de modification (uniquement
  // disponible quand donneesVehicule.vehiculeId est renseigné, donc en mode modification).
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
        message.formulaireErreur = err?.error?.erreur || "Échec de la suppression du véhicule.";
        message.formulaireEnvoi = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Traitement centralisé des réponses du backend ──

  private traiterReponse(conv: ConversationVM, reponse: AssistantChatResponse): void {
    if (conv.id !== reponse.conversationId) {
      conv.id = reponse.conversationId;
      conv.cleLocale = 'conv-' + reponse.conversationId;
      conv.messagesCharges = true;
      this.service.setConversationIdAssistant(conv.id);
    }

    const nouveauMessage: AssistantMessageVM = {
      role: 'assistant',
      contenu: reponse.reponse,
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

    this.enChargement = false;
    this.doitScroller = true;
  }

  private traiterErreur(conv: ConversationVM, err: any): void {
    this.enChargement = false;
    this.erreur = err?.error?.erreur || 'Une erreur est survenue. Réessaie dans un instant.';
  }

  // ── Affichage ──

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
}