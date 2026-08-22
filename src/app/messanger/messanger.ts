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

@Component({
  selector: 'app-messanger',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './messanger.html',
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

  constructor(
    private service: Service,
    private groupeService: GroupeService,
    private cdr: ChangeDetectorRef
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
        this.pollingConversations = setInterval(() => {
          if (!this.rechercheConversation) this.chargerConversations();
        }, 15000);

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
    this.chargerMessages();

    if (this.pollingMessages) clearInterval(this.pollingMessages);
    this.pollingMessages = setInterval(() => this.chargerMessages(), 5000);
  }

  fermerConversation(): void {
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
  
    this.loadingMessages = this.messages.length === 0;
  
    this.service.getConversation(this.utilisateur.id, this.conversationActive.utilisateurId).subscribe({
      next: (data) => {
        // Fusionne au lieu de remplacer si un audio est en cours de lecture,
        // pour préserver les références d'objets utilisées par *ngFor
        if (this.messageAudioEnLecture !== null) {
          // On met juste à jour les messages existants sans changer la référence du tableau
          data.forEach(nouveauMsg => {
            const index = this.messages.findIndex(m => m.id === nouveauMsg.id);
            if (index !== -1) {
              Object.assign(this.messages[index], nouveauMsg);
            } else {
              this.messages.push(nouveauMsg);
            }
          });
        } else {
          this.messages = data;
        }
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

  envoyerMessage(): void {
    const contenu = this.nouveauMessage.trim();
    if (!contenu || !this.utilisateur?.id || !this.conversationActive) return;

    this.envoiEnCours = true;

    this.service.envoyerMessage({
      expediteurId: this.utilisateur.id,
      destinataireId: this.conversationActive.utilisateurId,
      contenu
    }).subscribe({
      next: (msg) => {
        this.messages.push(msg);
        this.nouveauMessage = '';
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

    if (this.pollingMessagesGroupe) clearInterval(this.pollingMessagesGroupe);
    this.pollingMessagesGroupe = setInterval(() => this.chargerMessagesGroupe(), 5000);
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
        this.messagesGroupe.push(msg);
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
          this.messages.push(msg);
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
          this.messagesGroupe.push(msg);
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
}