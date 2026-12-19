import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Service } from '../service/service';
import { ConversationDto } from '../conversation-dto';
import { MessageDto } from '../message-dto';
import { GroupeService } from '../groupe-service';
import { Groupe } from '../groupe';
import { Membre } from '../membre';
import { MessageGroupe } from '../message-groupe';
import fixWebmDurationLib from 'webm-duration-fix';
import { AppelService } from '../appel-service';
import { TypeAppel } from '../appel';
import { MediaService } from '../media-service';
import { TempsReelService } from '../temps-reel.service';
import { Subscription, firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-messanger',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './messanger.html',
  styleUrl: './messanger.css',
})
export class Messanger implements OnInit, OnDestroy {
  amis: any[] = [];
  loadingAmis = true;
  errorAmis = false;
  utilisateur: any = null;

  conversations: ConversationDto[] = [];
  loadingConversations = true;
  errorConversations = false;

  // ── Recherche de conversations ──
  rechercheConversation = '';
  private debounceRecherche: any = null;

  conversationActive: ConversationDto | null = null;
  messages: MessageDto[] = [];
  loadingMessages = false;

  nouveauMessage = '';
  envoiEnCours = false;

  messageEnEdition: MessageDto | null = null;
  contenuEdition = '';

  // ── État des groupes ──
  ongletActif: 'messages' | 'groupes' = 'messages';
  groupes: Groupe[] = [];
  loadingGroupes = true;
  errorGroupes = false;
  groupeActif: Groupe | null = null;

  // ── État du chat de groupe ──
  vueGroupe: 'membres' | 'chat' = 'chat';
  messagesGroupe: MessageGroupe[] = [];
  loadingMessagesGroupe = false;
  nouveauMessageGroupe = '';
  envoiGroupeEnCours = false;

  private pollingConversations: any = null;
  private pollingMessages: any = null;
  private pollingMessagesGroupe: any = null;

  // ── ÉTAT ENREGISTREMENT VOCAL ──
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private streamAudio: MediaStream | null = null;
  private timerEnregistrement: any = null;

  enregistrementActif = false;
  dureeEnregistrement = 0; // en secondes
  envoiVocalEnCours = false;
  cibleEnregistrement: 'conversation' | 'groupe' | null = null;

  private readonly DUREE_MAX_ENREGISTREMENT = 180; // 3 minutes

  // ── PHOTOS / VIDÉOS (Cloudinary) ──
  mediaEnPreparation: {
    fichier: File;
    apercu: string;
    type: 'IMAGE' | 'VIDEO';
    cible: 'conversation' | 'groupe';
  } | null = null;
  legendeMedia = '';
  envoiMediaEnCours = false;
  progressionMedia = 0;
  mediaPleinEcran: { url: string; type: 'IMAGE' | 'VIDEO' } | null = null;

  // ── RÉPONSE, RÉACTIONS, « ÉCRIT… », MESSAGES RAPIDES ──
  reponseA: MessageDto | null = null;
  menuReactionId: number | null = null;
  autreEcrit = false;
  private timerEcrit: any = null;
  private dernierSignalEcriture = 0;
  readonly emojis = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  readonly messagesRapides = [
    "J'arrive dans 5 min 🚗",
    'Je suis devant 📍',
    'Retard de 10 min, désolé ⏱️',
    'Vous êtes où ?',
    'Merci ! 🙏',
  ];

  // ── APPELS (la fenêtre d'appel est le composant global <app-appel-ui>) ──
  appelOccupe = false;

  // ── TEMPS RÉEL & PAGINATION ──
  private readonly TAILLE_PAGE = 50;
  plusDeMessages = false;
  chargementAnciens = false;
  private abonnements: Subscription[] = [];
  private debounceConversations: any = null;

  constructor(
    private service: Service,
    private groupeService: GroupeService,
    private cdr: ChangeDetectorRef,
    private appelService: AppelService,
    public mediaService: MediaService,
    private tempsReel: TempsReelService
  ) {}

  ngOnInit(): void {
    const email = localStorage.getItem('email');
    if (!email) {
      this.loadingConversations = false;
      this.loadingGroupes = false;
      return;
    }

    this.service.user_dataill(email).subscribe({
      next: (user) => {
        this.utilisateur = user;
        this.chargerConversations();
        this.chargerAmis();
        this.chargerGroupes();

        // Le polling ne recharge que si aucune recherche n'est en cours,
        // pour ne pas écraser les résultats de recherche affichés.
        // Secours seulement : si le temps réel (SSE) est coupé, on recharge toutes les 15 s
        this.pollingConversations = setInterval(() => {
          if (!this.tempsReel.connecte && !this.rechercheConversation) this.chargerConversations();
        }, 15000);

        this.ecouterTempsReel();

        this.cdr.detectChanges();
      },
      error: () => {
        this.errorConversations = true;
        this.loadingConversations = false;
        this.loadingGroupes = false;
        this.cdr.detectChanges();
      }
    });
  }

  ngOnDestroy(): void {
    if (this.pollingConversations) clearInterval(this.pollingConversations);
    if (this.pollingMessages) clearInterval(this.pollingMessages);
    if (this.pollingMessagesGroupe) clearInterval(this.pollingMessagesGroupe);
    if (this.debounceRecherche) clearTimeout(this.debounceRecherche);

    // Libère le micro si l'utilisateur quitte pendant un enregistrement
    if (this.enregistrementActif) {
      this.annulerEnregistrement();
    }

    this.abonnements.forEach((a) => a.unsubscribe());
    if (this.debounceConversations) clearTimeout(this.debounceConversations);
    this.annulerMedia();
  }

  // ── AMIS ──
  chargerAmis(): void {
    if (!this.utilisateur?.id) return;

    this.service.getAmis(this.utilisateur.id).subscribe({
      next: (data) => {
        this.amis = data;
        this.loadingAmis = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.errorAmis = true;
        this.loadingAmis = false;
        this.cdr.detectChanges();
      }
    });
  }

  demarrerConversationAvecAmi(ami: any): void {
    const conversationExistante = this.conversations.find(c => c.utilisateurId === ami.id);
    if (conversationExistante) {
      this.ouvrirConversation(conversationExistante);
      return;
    }

    const nouvelleConversation: ConversationDto = {
      utilisateurId: ami.id,
      nom: ami.nom,
      prenom: ami.prenom,
      dernierMessage: '',
      dernierMessageDeMoi: false,
      dateDernierMessage: null as any,
      nombreNonLus: 0
    };

    this.ouvrirConversation(nouvelleConversation);
  }

  // ── CONVERSATIONS ──
  chargerConversations(): void {
    if (!this.utilisateur?.id) return;

    this.service.getConversations(this.utilisateur.id).subscribe({
      next: (data) => {
        this.conversations = data;
        this.loadingConversations = false;

        if (this.conversationActive) {
          const majee = data.find(c => c.utilisateurId === this.conversationActive!.utilisateurId);
          if (majee) this.conversationActive = majee;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.errorConversations = true;
        this.loadingConversations = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── RECHERCHE DE CONVERSATIONS ──
  onRechercheChange(): void {
    if (this.debounceRecherche) clearTimeout(this.debounceRecherche);

    this.debounceRecherche = setTimeout(() => {
      this.rechercherConversations();
    }, 300);
  }

  rechercherConversations(): void {
    if (!this.utilisateur?.id) return;

    this.loadingConversations = this.conversations.length === 0;

    this.service.rechercherConversations(this.utilisateur.id, this.rechercheConversation).subscribe({
      next: (data) => {
        this.conversations = data;
        this.loadingConversations = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.errorConversations = true;
        this.loadingConversations = false;
        this.cdr.detectChanges();
      }
    });
  }

  effacerRecherche(): void {
    this.rechercheConversation = '';
    this.chargerConversations();
  }

  ouvrirConversation(conv: ConversationDto): void {
    this.conversationActive = conv;
    this.messages = [];
    this.plusDeMessages = false;
    this.chargerMessages();

    // Secours seulement : si le temps réel est coupé, on recharge toutes les 5 s
    if (this.pollingMessages) clearInterval(this.pollingMessages);
    this.pollingMessages = setInterval(() => {
      if (!this.tempsReel.connecte) this.chargerMessages();
    }, 5000);
  }

  fermerConversation(): void {
    this.reponseA = null;
    this.menuReactionId = null;
    this.autreEcrit = false;
    this.conversationActive = null;
    this.messages = [];
    if (this.pollingMessages) clearInterval(this.pollingMessages);

    // Sécurité : on annule un enregistrement en cours pour cette conversation
    if (this.enregistrementActif && this.cibleEnregistrement === 'conversation') {
      this.annulerEnregistrement();
    }
  }

  chargerMessages(): void {
    if (!this.utilisateur?.id || !this.conversationActive) return;

    const premierChargement = this.messages.length === 0;
    this.loadingMessages = premierChargement;
    const autreId = this.conversationActive.utilisateurId;

    // Seulement les 50 derniers messages (les plus anciens se chargent avec le bouton en haut)
    this.service.getConversation(this.utilisateur.id, autreId, this.TAILLE_PAGE).subscribe({
      next: (data) => {
        if (this.conversationActive?.utilisateurId !== autreId) return;
        if (premierChargement) this.plusDeMessages = data.length >= this.TAILLE_PAGE;
        this.fusionnerMessages(data);
        this.loadingMessages = false;
        if (this.conversationActive) this.conversationActive.nombreNonLus = 0;
        this.cdr.detectChanges();
      },
      error: () => {
        this.loadingMessages = false;
        this.cdr.detectChanges();
      }
    });
  }

  chargerMessagesPlusAnciens(): void {
    if (!this.utilisateur?.id || !this.conversationActive || this.chargementAnciens) return;
    const plusAncien = this.messages[0];
    if (!plusAncien) return;

    this.chargementAnciens = true;
    const autreId = this.conversationActive.utilisateurId;
    this.service.getConversation(this.utilisateur.id, autreId, this.TAILLE_PAGE, plusAncien.id).subscribe({
      next: (data) => {
        if (this.conversationActive?.utilisateurId === autreId) {
          const connus = new Set(this.messages.map((m) => m.id));
          this.messages = [...data.filter((m) => !connus.has(m.id)), ...this.messages];
          this.plusDeMessages = data.length >= this.TAILLE_PAGE;
        }
        this.chargementAnciens = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.chargementAnciens = false;
        this.cdr.detectChanges();
      }
    });
  }

  /**
   * Fusionne les derniers messages reçus du serveur avec ceux déjà affichés,
   * sans perdre les anciens messages chargés et sans recréer les objets
   * (un message vocal en cours de lecture continue de jouer).
   */
  private fusionnerMessages(recents: MessageDto[]): void {
    if (recents.length === 0) {
      this.messages = [];
      return;
    }
    const minId = recents[0].id;
    const idsRecents = new Set(recents.map((m) => m.id));
    // Retire les messages récents supprimés entre-temps
    this.messages = this.messages.filter((m) => m.id < minId || idsRecents.has(m.id));
    recents.forEach((r) => this.ajouterOuMettreAJour(r));
  }

  private ajouterOuMettreAJour(msg: MessageDto): void {
    const index = this.messages.findIndex((m) => m.id === msg.id);
    if (index !== -1) {
      Object.assign(this.messages[index], msg);
    } else {
      this.messages.push(msg);
      this.messages.sort((a, b) => a.id - b.id);
    }
  }

  envoyerMessage(): void {
    const contenu = this.nouveauMessage.trim();
    if (!contenu || !this.utilisateur?.id || !this.conversationActive) return;

    this.envoiEnCours = true;
    const reponseAId = this.reponseA?.id ?? null;

    this.service.envoyerMessage({
      expediteurId: this.utilisateur.id,
      destinataireId: this.conversationActive.utilisateurId,
      contenu,
      reponseAId
    }).subscribe({
      next: (msg) => {
        this.ajouterOuMettreAJour(msg);
        this.nouveauMessage = '';
        this.reponseA = null;
        this.envoiEnCours = false;
        this.chargerConversations();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Erreur envoi message:', err);
        this.envoiEnCours = false;
        this.cdr.detectChanges();
      }
    });
  }

  commencerEdition(msg: MessageDto): void {
    this.messageEnEdition = msg;
    this.contenuEdition = msg.contenu;
  }

  annulerEdition(): void {
    this.messageEnEdition = null;
    this.contenuEdition = '';
  }

  validerEdition(): void {
    const contenu = this.contenuEdition.trim();
    if (!contenu || !this.messageEnEdition || !this.utilisateur?.id) return;

    this.service.modifierMessage(this.messageEnEdition.id, this.utilisateur.id, contenu).subscribe({
      next: (updated) => {
        const index = this.messages.findIndex(m => m.id === updated.id);
        if (index !== -1) this.messages[index] = updated;
        this.annulerEdition();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Erreur modification message:', err);
        this.cdr.detectChanges();
      }
    });
  }

  supprimerMessage(msg: MessageDto): void {
    if (!this.utilisateur?.id) return;

    this.service.supprimerMessage(msg.id, this.utilisateur.id).subscribe({
      next: () => {
        this.messages = this.messages.filter(m => m.id !== msg.id);
        this.chargerConversations();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Erreur suppression message:', err);
        this.cdr.detectChanges();
      }
    });
  }

  estDeMoi(msg: MessageDto): boolean {
    return msg.expediteurId === this.utilisateur?.id;
  }

  initiales(nom?: string, prenom?: string): string {
    return `${prenom?.charAt(0) ?? ''}${nom?.charAt(0) ?? ''}`.toUpperCase();
  }

  tempsRelatif(dateStr: string): string {
    const now = new Date();
    const date = new Date(dateStr);
    const diff = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diff < 60) return 'À l\'instant';
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
    return `${Math.floor(diff / 86400)}j`;
  }

  // ── GROUPES ──
  changerOnglet(onglet: 'messages' | 'groupes'): void {
    this.ongletActif = onglet;
    this.groupeActif = null;
  }

  chargerGroupes(): void {
    if (!this.utilisateur?.id) return;

    this.groupeService.getGroupesByUtilisateur(this.utilisateur.id).subscribe({
      next: (data) => {
        this.groupes = data;
        this.loadingGroupes = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.errorGroupes = true;
        this.loadingGroupes = false;
        this.cdr.detectChanges();
      }
    });
  }

  ouvrirGroupe(groupe: Groupe): void {
    this.groupeActif = groupe;
    this.vueGroupe = 'chat';
    this.messagesGroupe = [];
    this.chargerMessagesGroupe();

    // Secours seulement : si le temps réel est coupé, on recharge toutes les 5 s
    if (this.pollingMessagesGroupe) clearInterval(this.pollingMessagesGroupe);
    this.pollingMessagesGroupe = setInterval(() => {
      if (!this.tempsReel.connecte) this.chargerMessagesGroupe();
    }, 5000);
  }

  fermerGroupe(): void {
    this.groupeActif = null;
    this.messagesGroupe = [];
    if (this.pollingMessagesGroupe) clearInterval(this.pollingMessagesGroupe);

    if (this.enregistrementActif && this.cibleEnregistrement === 'groupe') {
      this.annulerEnregistrement();
    }
  }

  changerVueGroupe(vue: 'membres' | 'chat'): void {
    this.vueGroupe = vue;
  }

  estAdminDuGroupe(groupe: Groupe): boolean {
    return groupe.adminId === this.utilisateur?.id;
  }

  retirerMembre(membre: Membre): void {
    if (!this.groupeActif || !this.utilisateur?.id) return;

    const confirmation = confirm(`Retirer ${membre.prenom} ${membre.nom} du groupe ?`);
    if (!confirmation) return;

    this.groupeService
      .supprimerMembre(this.groupeActif.id, membre.id, this.utilisateur.id)
      .subscribe({
        next: () => {
          this.groupeActif = {
            ...this.groupeActif!,
            membres: this.groupeActif!.membres.filter(m => m.id !== membre.id)
          };
          this.chargerGroupes();
          this.cdr.detectChanges();
        },
        error: (err) => {
          alert(err.error?.message || 'Erreur lors de la suppression.');
          this.cdr.detectChanges();
        }
      });
  }

  // ── CHAT DE GROUPE ──
  chargerMessagesGroupe(): void {
    if (!this.groupeActif) return;

    this.loadingMessagesGroupe = this.messagesGroupe.length === 0;

    this.groupeService.getMessagesDuGroupe(this.groupeActif.id).subscribe({
      next: (data) => {
        this.messagesGroupe = data;
        this.loadingMessagesGroupe = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.loadingMessagesGroupe = false;
        this.cdr.detectChanges();
      }
    });
  }

  envoyerMessageGroupe(): void {
    const contenu = this.nouveauMessageGroupe.trim();
    if (!contenu || !this.utilisateur?.id || !this.groupeActif) return;

    this.envoiGroupeEnCours = true;

    this.groupeService.envoyerMessageGroupe({
      groupeId: this.groupeActif.id,
      auteurId: this.utilisateur.id,
      contenu
    }).subscribe({
      next: (msg) => {
        if (!this.messagesGroupe.some((m) => m.id === msg.id)) this.messagesGroupe.push(msg);
        this.nouveauMessageGroupe = '';
        this.envoiGroupeEnCours = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Erreur envoi message groupe:', err);
        this.envoiGroupeEnCours = false;
        this.cdr.detectChanges();
      }
    });
  }

  estAuteurGroupe(msg: MessageGroupe): boolean {
    return msg.auteurId === this.utilisateur?.id;
  }

  photoUrl(url?: string | null): string {
    return this.service.getPhotoUrl(url);
  }

  onImageError(entite: { photoUrl?: string | null }): void {
    entite.photoUrl = null;
  }

  // ══════════════════════════════════════════════
  // ── ENREGISTREMENT & ENVOI DE MESSAGES VOCAUX ──
  // ══════════════════════════════════════════════

  async demarrerEnregistrement(cible: 'conversation' | 'groupe'): Promise<void> {
    if (this.enregistrementActif) return;

    try {
      this.streamAudio = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      alert("Impossible d'accéder au microphone. Vérifiez les autorisations du navigateur.");
      return;
    }

    this.cibleEnregistrement = cible;
    this.audioChunks = [];
    this.dureeEnregistrement = 0;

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
    this.cibleEnregistrement = null;
    this.cdr.detectChanges();
  }

  // ── Correction de la durée WebM (fix pour la lecture coupée après 2s) ──
 
  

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
      this.envoyerMessageVocal(audioBlob, dureeFinale);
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

  private envoyerMessageVocal(audioBlob: Blob, duree: number): void {
    this.envoiVocalEnCours = true;
    const cible = this.cibleEnregistrement;

    if (cible === 'conversation' && this.conversationActive && this.utilisateur?.id) {
      this.service.envoyerMessageVocal(
        this.utilisateur.id,
        this.conversationActive.utilisateurId,
        audioBlob,
        duree
      ).subscribe({
        next: (msg) => {
          this.ajouterOuMettreAJour(msg);
          this.chargerConversations();
          this.finaliserEnvoiVocal();
        },
        error: (err) => {
          console.error('Erreur envoi message vocal:', err);
          alert("Échec de l'envoi du message vocal.");
          this.finaliserEnvoiVocal();
        }
      });
    } else if (cible === 'groupe' && this.groupeActif && this.utilisateur?.id) {
      this.service.envoyerMessageVocalGroupe(
        this.groupeActif.id,
        this.utilisateur.id,
        audioBlob,
        duree
      ).subscribe({
        next: (msg) => {
          if (!this.messagesGroupe.some((m) => m.id === msg.id)) this.messagesGroupe.push(msg);
          this.finaliserEnvoiVocal();
        },
        error: (err) => {
          console.error('Erreur envoi message vocal groupe:', err);
          alert("Échec de l'envoi du message vocal.");
          this.finaliserEnvoiVocal();
        }
      });
    } else {
      this.finaliserEnvoiVocal();
    }
  }

  private finaliserEnvoiVocal(): void {
    this.envoiVocalEnCours = false;
    this.audioChunks = [];
    this.dureeEnregistrement = 0;
    this.cibleEnregistrement = null;
    this.cdr.detectChanges();
  }

  formatDuree(secondes: number): string {
    const m = Math.floor(secondes / 60);
    const s = secondes % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  // ── LECTURE AUDIO PERSONNALISÉE ──
  messageAudioEnLecture: number | null = null;
  private audioElements: Map<number, HTMLAudioElement> = new Map();


  onAudioEnded(msgId: number): void {
    if (this.messageAudioEnLecture === msgId) {
      this.messageAudioEnLecture = null;
      this.cdr.detectChanges();
    }
  }

  estEnLecture(msg: MessageDto | MessageGroupe): boolean {
    return this.messageAudioEnLecture === msg.id;
  }

  // Génère des hauteurs de barres pseudo-aléatoires mais stables (basées sur l'id du message)
  barresWaveform(msgId: number): number[] {
    const barres: number[] = [];
    let seed = msgId;
    for (let i = 0; i < 24; i++) {
      seed = (seed * 9301 + 49297) % 233280;
      const hauteur = 20 + (seed / 233280) * 80; // entre 20% et 100%
      barres.push(hauteur);
    }
    return barres;
  }

  audioUrl(url?: string | null): string {
    return this.service.getAudioUrl(url);
  }
  private async fixWebmDuration(blob: Blob): Promise<Blob> {
    try {
      return await fixWebmDurationLib(blob);
    } catch (err) {
      console.error('Erreur lors de la correction de la durée du blob audio:', err);
      return blob;
    }
}
trackByMessageId(index: number, msg: MessageDto): number {
  return msg.id;
}

trackByMessageGroupeId(index: number, msg: MessageGroupe): number {
  return msg.id;
}
toggleLecture(msg: MessageDto | MessageGroupe, audioEl: HTMLAudioElement): void {
  if (this.messageAudioEnLecture !== null && this.messageAudioEnLecture !== msg.id) {
    const precedent = this.audioElements.get(this.messageAudioEnLecture);
    precedent?.pause();
    if (precedent) precedent.currentTime = 0;
  }

  this.audioElements.set(msg.id, audioEl);

  if (this.messageAudioEnLecture === msg.id) {
    audioEl.pause();
    this.messageAudioEnLecture = null;
  } else {
    console.log('URL audio:', audioEl.src); // ← à vérifier dans la console
    audioEl.play().catch(err => {
      console.error('Erreur lecture audio:', err, 'src:', audioEl.src);
    });
    this.messageAudioEnLecture = msg.id;
  }
  this.cdr.detectChanges();
}
onAudioError(event: Event): void {
  const el = event.target as HTMLAudioElement;
  console.error('Audio error code:', el.error?.code, 'message:', el.error?.message, 'src:', el.currentSrc);
}

  // ══════════════════════════════════════════════
  // ── PHOTOS & VIDÉOS (Cloudinary) ──
  // ══════════════════════════════════════════════

  onFichierChoisi(event: Event, cible: 'conversation' | 'groupe'): void {
    const input = event.target as HTMLInputElement;
    const fichier = input.files?.[0];
    input.value = ''; // permet de rechoisir le même fichier
    if (!fichier) return;

    const type = this.mediaService.typeDuFichier(fichier);
    if (!type) {
      alert('Choisissez une photo ou une vidéo.');
      return;
    }
    const max = type === 'IMAGE' ? this.mediaService.TAILLE_MAX_IMAGE : this.mediaService.TAILLE_MAX_VIDEO;
    if (fichier.size > max) {
      alert(`Fichier trop lourd (maximum ${Math.round(max / 1024 / 1024)} Mo).`);
      return;
    }

    this.annulerMedia();
    this.mediaEnPreparation = { fichier, apercu: URL.createObjectURL(fichier), type, cible };
    this.legendeMedia = '';
    this.progressionMedia = 0;
    this.cdr.detectChanges();
  }

  annulerMedia(): void {
    if (this.envoiMediaEnCours) return;
    if (this.mediaEnPreparation) URL.revokeObjectURL(this.mediaEnPreparation.apercu);
    this.mediaEnPreparation = null;
    this.legendeMedia = '';
    this.progressionMedia = 0;
  }

  async envoyerMedia(): Promise<void> {
    const media = this.mediaEnPreparation;
    if (!media || this.envoiMediaEnCours || !this.utilisateur?.id) return;

    this.envoiMediaEnCours = true;
    this.progressionMedia = 0;
    this.cdr.detectChanges();

    try {
      const envoye = await this.mediaService.envoyerVersCloudinary(media.fichier, (pct) => {
        this.progressionMedia = pct;
        this.cdr.detectChanges();
      });

      const legende = this.legendeMedia.trim() || undefined;

      if (media.cible === 'conversation' && this.conversationActive) {
        const msg = await firstValueFrom(
          this.mediaService.envoyerMessageMedia({
            destinataireId: this.conversationActive.utilisateurId,
            typeMessage: envoye.type,
            mediaUrl: envoye.url,
            dureeMedia: envoye.duree,
            legende,
          })
        );
        this.ajouterOuMettreAJour(msg);
        this.chargerConversations();
      } else if (media.cible === 'groupe' && this.groupeActif) {
        const msg = await firstValueFrom(
          this.mediaService.envoyerMessageMediaGroupe({
            groupeId: this.groupeActif.id,
            typeMessage: envoye.type,
            mediaUrl: envoye.url,
            dureeMedia: envoye.duree,
            legende,
          })
        );
        if (!this.messagesGroupe.some((m) => m.id === msg.id)) this.messagesGroupe.push(msg);
      }

      this.envoiMediaEnCours = false;
      this.annulerMedia();
    } catch (err: any) {
      console.error('Erreur envoi média :', err);
      alert(err?.error?.message || err?.message || "Échec de l'envoi du fichier.");
      this.envoiMediaEnCours = false;
    }
    this.cdr.detectChanges();
  }

  estLegende(msg: MessageDto | MessageGroupe): boolean {
    return !!msg.contenu && msg.contenu !== '📷 Photo' && msg.contenu !== '🎬 Vidéo';
  }

  ouvrirMediaPleinEcran(msg: MessageDto | MessageGroupe): void {
    if (!msg.mediaUrl) return;
    this.mediaPleinEcran = { url: msg.mediaUrl, type: msg.typeMessage === 'VIDEO' ? 'VIDEO' : 'IMAGE' };
  }

  fermerMediaPleinEcran(): void {
    this.mediaPleinEcran = null;
  }

  // ══════════════════════════════════════════════
  // ── RÉPONSE, RÉACTIONS, « ÉCRIT… », « VU », MESSAGES RAPIDES ──
  // ══════════════════════════════════════════════

  repondre(msg: MessageDto): void {
    this.reponseA = msg;
    this.menuReactionId = null;
  }

  annulerReponse(): void {
    this.reponseA = null;
  }

  apercuReponse(msg: MessageDto): string {
    const t = msg.contenu || '';
    return t.length > 80 ? t.slice(0, 77) + '…' : t;
  }

  envoyerMessageRapide(texte: string): void {
    if (this.envoiEnCours) return;
    this.nouveauMessage = texte;
    this.envoyerMessage();
  }

  basculerMenuReaction(msg: MessageDto, event?: Event): void {
    event?.preventDefault(); // appui long / clic droit : pas de menu du navigateur
    this.menuReactionId = this.menuReactionId === msg.id ? null : msg.id;
  }

  reagir(msg: MessageDto, emoji: string): void {
    this.menuReactionId = null;
    this.service.reagirMessage(msg.id, emoji).subscribe({
      next: (reactions) => {
        msg.reactions = reactions;
        this.cdr.detectChanges();
      },
      error: () => {},
    });
  }

  /** Réactions regroupées : [{ emoji: '👍', nombre: 2, moi: true }] */
  resumeReactions(msg: MessageDto): { emoji: string; nombre: number; moi: boolean }[] {
    const groupes = new Map<string, { emoji: string; nombre: number; moi: boolean }>();
    for (const r of msg.reactions ?? []) {
      const g = groupes.get(r.emoji) ?? { emoji: r.emoji, nombre: 0, moi: false };
      g.nombre++;
      if (r.utilisateurId === this.utilisateur?.id) g.moi = true;
      groupes.set(r.emoji, g);
    }
    return [...groupes.values()];
  }

  /** Pendant la saisie : prévient l'autre au plus toutes les 3 secondes. */
  onSaisie(): void {
    const conv = this.conversationActive;
    if (!conv || !this.nouveauMessage.trim()) return;
    const maintenant = Date.now();
    if (maintenant - this.dernierSignalEcriture < 3000) return;
    this.dernierSignalEcriture = maintenant;
    this.service.signalerEcriture(conv.utilisateurId).subscribe({ error: () => {} });
  }

  /** Id de mon dernier message : c'est sous lui qu'on affiche « Vu » / « Envoyé ». */
  get idDernierMessageDeMoi(): number | null {
    for (let i = this.messages.length - 1; i >= 0; i--) {
      if (this.estDeMoi(this.messages[i])) return this.messages[i].id;
    }
    return null;
  }

  statutLecture(msg: MessageDto): string {
    if (!msg.estLu) return 'Envoyé';
    if (!msg.dateLecture) return 'Vu';
    const d = new Date(msg.dateLecture);
    const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const aujourdhui = new Date().toDateString() === d.toDateString();
    return aujourdhui ? `Vu à ${heure}` : `Vu le ${d.toLocaleDateString('fr-FR')} à ${heure}`;
  }

  // ══════════════════════════════════════════════
  // ── APPELS VOCAUX & VIDÉO ──
  // La fenêtre d'appel est le composant global <app-appel-ui> (visible sur toutes les pages)
  // ══════════════════════════════════════════════

  lancerAppel(type: TypeAppel): void {
    const conv = this.conversationActive;
    if (!conv || this.appelOccupe) return;
    this.appelService.demanderAppel({
      utilisateurId: conv.utilisateurId,
      nom: conv.nom,
      prenom: conv.prenom,
      photoUrl: conv.photoUrl,
      type,
    });
  }

  // ══════════════════════════════════════════════
  // ── TEMPS RÉEL (SSE) ──
  // ══════════════════════════════════════════════

  private ecouterTempsReel(): void {
    this.abonnements.push(
      this.appelService.occupe$.subscribe((occupe) => {
        this.appelOccupe = occupe;
        this.cdr.detectChanges();
      }),

      // Nouveau message privé (texte, vocal, photo, vidéo, trace d'appel)
      this.tempsReel.ecouter<MessageDto>('message').subscribe((msg) => {
        const moi = this.utilisateur?.id;
        const autreId = msg.expediteurId === moi ? msg.destinataireId : msg.expediteurId;
        if (this.conversationActive?.utilisateurId === autreId) {
          if (msg.expediteurId === autreId) this.autreEcrit = false;
          this.ajouterOuMettreAJour(msg);
          // Conversation ouverte : le message est lu tout de suite
          if (msg.destinataireId === moi && moi) {
            this.service.marquerMessagesLus(moi, autreId).subscribe({ error: () => {} });
          }
        }
        this.planifierRechargementConversations();
        this.cdr.detectChanges();
      }),

      this.tempsReel.ecouter<MessageDto>('message-modifie').subscribe((msg) => {
        const index = this.messages.findIndex((m) => m.id === msg.id);
        if (index !== -1) Object.assign(this.messages[index], msg);
        this.planifierRechargementConversations();
        this.cdr.detectChanges();
      }),

      this.tempsReel.ecouter<{ id: number }>('message-supprime').subscribe((e) => {
        this.messages = this.messages.filter((m) => m.id !== e.id);
        this.planifierRechargementConversations();
        this.cdr.detectChanges();
      }),

      // Nouveau message dans un groupe
      this.tempsReel
        .ecouter<{ groupeId: number; message: MessageGroupe }>('message-groupe')
        .subscribe((e) => {
          if (this.groupeActif?.id === e.groupeId && !this.messagesGroupe.some((m) => m.id === e.message.id)) {
            this.messagesGroupe.push(e.message);
            this.cdr.detectChanges();
          }
        }),

      // « En train d'écrire… »
      this.tempsReel.ecouter<{ expediteurId: number }>('ecriture').subscribe((e) => {
        if (this.conversationActive?.utilisateurId !== e.expediteurId) return;
        this.autreEcrit = true;
        if (this.timerEcrit) clearTimeout(this.timerEcrit);
        this.timerEcrit = setTimeout(() => {
          this.autreEcrit = false;
          this.cdr.detectChanges();
        }, 4500);
        this.cdr.detectChanges();
      }),

      // « Vu » : l'autre a lu mes messages
      this.tempsReel.ecouter<{ lecteurId: number; date: string }>('messages-lus').subscribe((e) => {
        if (this.conversationActive?.utilisateurId !== e.lecteurId) return;
        this.messages.forEach((m) => {
          if (this.estDeMoi(m) && !m.estLu) {
            m.estLu = true;
            m.dateLecture = e.date;
          }
        });
        this.cdr.detectChanges();
      }),

      // Réaction ajoutée ou retirée
      this.tempsReel
        .ecouter<{ messageId: number; reactions: { emoji: string; utilisateurId: number }[] }>('reaction')
        .subscribe((e) => {
          const msg = this.messages.find((m) => m.id === e.messageId);
          if (msg) {
            msg.reactions = e.reactions;
            this.cdr.detectChanges();
          }
        }),

      // Après une coupure du temps réel, on recharge pour ne rien rater
      this.tempsReel.connecte$.subscribe((connecte) => {
        if (!connecte) return;
        if (!this.rechercheConversation) this.chargerConversations();
        if (this.conversationActive) this.chargerMessages();
        if (this.groupeActif) this.chargerMessagesGroupe();
      })
    );
  }

  // Plusieurs messages d'un coup → un seul rechargement de la liste
  private planifierRechargementConversations(): void {
    if (this.rechercheConversation) return;
    if (this.debounceConversations) clearTimeout(this.debounceConversations);
    this.debounceConversations = setTimeout(() => this.chargerConversations(), 600);
  }
}
