import { Component, OnInit, OnDestroy, ChangeDetectorRef, ElementRef, HostListener, ViewChild } from '@angular/core';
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
import { Appel, TypeAppel } from '../appel';
import { MediaService } from '../media-service';
import { firstValueFrom } from 'rxjs';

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

  // ── APPELS VOCAUX / VIDÉO (Agora) ──
  appelActif: Appel | null = null;   // appel sortant ou décroché
  appelEntrant: Appel | null = null; // quelqu'un m'appelle
  etatAppel: 'sortant' | 'connexion' | 'en-cours' | null = null;
  interlocuteur: { nom: string; prenom: string; photoUrl?: string | null } | null = null;
  dureeAppel = 0;
  microCoupe = false;
  cameraCoupee = false;
  distantAVideo = false;
  messageAppel = '';

  @ViewChild('videoLocale') videoLocale?: ElementRef<HTMLDivElement>;
  @ViewChild('videoDistante') videoDistante?: ElementRef<HTMLDivElement>;

  private pollingAppelEntrant: any = null;
  private pollingAppelActif: any = null;
  private timerAppel: any = null;
  private timerMessageAppel: any = null;
  private sonnerie: { ctx: AudioContext; timer: any } | null = null;

  constructor(
    private service: Service,
    private groupeService: GroupeService,
    private cdr: ChangeDetectorRef,
    private appelService: AppelService,
    public mediaService: MediaService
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

        // Appels entrants : vérification toutes les 3 secondes tant que la page est ouverte
        this.verifierAppelEntrant();
        this.pollingAppelEntrant = setInterval(() => this.verifierAppelEntrant(), 3000);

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

    if (this.pollingAppelEntrant) clearInterval(this.pollingAppelEntrant);
    if (this.timerMessageAppel) clearTimeout(this.timerMessageAppel);
    if (this.appelActif) {
      this.appelService.terminer(this.appelActif.id).subscribe({ error: () => {} });
    }
    if (this.appelActif || this.appelEntrant) {
      this.finirAppel('');
    }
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
        this.messages.push(msg);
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
        this.messagesGroupe.push(msg);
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
  // ── APPELS VOCAUX & VIDÉO (Agora) ──
  // ══════════════════════════════════════════════

  lancerAppel(type: TypeAppel): void {
    const conv = this.conversationActive;
    if (!conv || this.appelActif || this.appelEntrant) return;

    this.appelService.demarrer(conv.utilisateurId, type).subscribe({
      next: async (appel) => {
        this.appelActif = appel;
        this.etatAppel = 'sortant';
        this.interlocuteur = { nom: conv.nom, prenom: conv.prenom, photoUrl: conv.photoUrl };
        this.reinitialiserControles();
        this.cdr.detectChanges(); // crée les zones vidéo avant de rejoindre le canal

        try {
          await this.appelService.rejoindre(
            appel,
            this.videoLocale?.nativeElement,
            this.videoDistante?.nativeElement,
            this.evenementsAgora()
          );
        } catch (e) {
          console.error('Erreur Agora :', e);
          this.appelService.terminer(appel.id).subscribe({ error: () => {} });
          this.finirAppel(this.messageErreurMedia(e, type));
          return;
        }

        if (this.etatAppel === 'sortant') this.demarrerSonnerie('sortante');
        this.pollingAppelActif = setInterval(() => this.verifierAppelActif(), 2500);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.afficherMessageAppel(err.error?.message || "Impossible de lancer l'appel.");
      },
    });
  }

  accepterAppel(): void {
    const appel = this.appelEntrant;
    if (!appel) return;
    this.arreterSonnerie();

    this.appelService.accepter(appel.id).subscribe({
      next: async (a) => {
        this.appelEntrant = null;
        this.appelActif = a;
        this.etatAppel = 'connexion';
        this.interlocuteur = { nom: a.appelantNom, prenom: a.appelantPrenom, photoUrl: a.appelantPhotoUrl };
        this.reinitialiserControles();
        this.cdr.detectChanges();

        try {
          await this.appelService.rejoindre(
            a,
            this.videoLocale?.nativeElement,
            this.videoDistante?.nativeElement,
            this.evenementsAgora()
          );
        } catch (e) {
          console.error('Erreur Agora :', e);
          this.appelService.terminer(a.id).subscribe({ error: () => {} });
          this.finirAppel(this.messageErreurMedia(e, a.type));
          return;
        }

        this.passerEnCours();
        this.pollingAppelActif = setInterval(() => this.verifierAppelActif(), 3000);
      },
      error: (err) => {
        this.appelEntrant = null;
        this.afficherMessageAppel(err.error?.message || "L'appel n'est plus disponible.");
      },
    });
  }

  refuserAppel(): void {
    const appel = this.appelEntrant;
    if (!appel) return;
    this.arreterSonnerie();
    this.appelEntrant = null;
    this.appelService.refuser(appel.id).subscribe({ error: () => {} });
    this.cdr.detectChanges();
  }

  raccrocher(): void {
    const appel = this.appelActif;
    if (!appel) return;
    this.appelService.terminer(appel.id).subscribe({
      next: () => this.rechargerConversationDe(appel),
      error: () => {},
    });
    this.finirAppel('Appel terminé');
  }

  async basculerMicro(): Promise<void> {
    this.microCoupe = !this.microCoupe;
    await this.appelService.couperMicro(this.microCoupe);
    this.cdr.detectChanges();
  }

  async basculerCamera(): Promise<void> {
    this.cameraCoupee = !this.cameraCoupee;
    await this.appelService.couperCamera(this.cameraCoupee);
    this.cdr.detectChanges();
  }

  texteEtatAppel(): string {
    switch (this.etatAppel) {
      case 'sortant':
        return 'Appel en cours…';
      case 'connexion':
        return 'Connexion…';
      case 'en-cours':
        return this.formatDuree(this.dureeAppel);
      default:
        return '';
    }
  }

  // Si l'onglet est fermé pendant un appel, on raccroche quand même
  @HostListener('window:beforeunload')
  onFermeturePage(): void {
    if (this.appelActif) this.appelService.terminerEnQuittantLaPage(this.appelActif.id);
    if (this.appelEntrant) this.appelService.terminerEnQuittantLaPage(this.appelEntrant.id);
  }

  private verifierAppelEntrant(): void {
    if (!this.utilisateur?.id || this.appelActif) return;

    this.appelService.appelEntrant().subscribe({
      next: (appel) => {
        if (appel && !this.appelEntrant) {
          this.appelEntrant = appel;
          this.demarrerSonnerie('entrante');
        } else if (!appel && this.appelEntrant) {
          // L'appelant a raccroché avant qu'on réponde
          this.appelEntrant = null;
          this.arreterSonnerie();
          this.chargerConversations();
        }
        this.cdr.detectChanges();
      },
      error: () => {},
    });
  }

  private verifierAppelActif(): void {
    const appel = this.appelActif;
    if (!appel) return;

    this.appelService.etat(appel.id).subscribe({
      next: (a) => {
        if (this.appelActif?.id !== a.id) return;
        if (a.statut === 'EN_COURS' && this.etatAppel === 'sortant') {
          this.passerEnCours();
        } else if (a.statut === 'REFUSE') {
          this.rechargerConversationDe(a);
          this.finirAppel('Appel refusé');
        } else if (a.statut === 'MANQUE') {
          this.rechargerConversationDe(a);
          this.finirAppel('Pas de réponse');
        } else if (a.statut === 'TERMINE') {
          this.rechargerConversationDe(a);
          this.finirAppel('Appel terminé');
        }
      },
      error: () => {},
    });
  }

  private evenementsAgora() {
    return {
      onDistantRejoint: () => {
        if (this.etatAppel !== 'en-cours') this.passerEnCours();
      },
      onDistantParti: () => {
        // L'autre a raccroché (ou perdu la connexion)
        if (this.appelActif) this.raccrocher();
      },
      onDistantVideo: (active: boolean) => {
        this.distantAVideo = active;
        this.cdr.detectChanges();
      },
    };
  }

  private passerEnCours(): void {
    if (this.etatAppel === 'en-cours') return;
    this.etatAppel = 'en-cours';
    this.arreterSonnerie();
    this.dureeAppel = 0;
    if (this.timerAppel) clearInterval(this.timerAppel);
    this.timerAppel = setInterval(() => {
      this.dureeAppel++;
      this.cdr.detectChanges();
    }, 1000);
    this.cdr.detectChanges();
  }

  private finirAppel(message: string): void {
    if (this.pollingAppelActif) clearInterval(this.pollingAppelActif);
    if (this.timerAppel) clearInterval(this.timerAppel);
    this.pollingAppelActif = null;
    this.timerAppel = null;
    this.arreterSonnerie();
    this.appelService.quitter();

    this.appelActif = null;
    this.appelEntrant = null;
    this.etatAppel = null;
    this.interlocuteur = null;
    this.distantAVideo = false;
    this.dureeAppel = 0;

    if (message) this.afficherMessageAppel(message);
    this.cdr.detectChanges();
  }

  private reinitialiserControles(): void {
    this.microCoupe = false;
    this.cameraCoupee = false;
    this.distantAVideo = false;
    this.dureeAppel = 0;
  }

  private afficherMessageAppel(message: string): void {
    this.messageAppel = message;
    if (this.timerMessageAppel) clearTimeout(this.timerMessageAppel);
    this.timerMessageAppel = setTimeout(() => {
      this.messageAppel = '';
      this.cdr.detectChanges();
    }, 3500);
    this.cdr.detectChanges();
  }

  /** Recharge la conversation pour afficher la ligne "📞 Appel vocal · 1:23". */
  private rechargerConversationDe(appel: Appel): void {
    const autreId = appel.appelantId === this.utilisateur?.id ? appel.destinataireId : appel.appelantId;
    setTimeout(() => {
      if (this.conversationActive?.utilisateurId === autreId) this.chargerMessages();
      this.chargerConversations();
    }, 800);
  }

  private messageErreurMedia(e: any, type: TypeAppel): string {
    const nom = String(e?.name || e?.code || '');
    if (nom.includes('PERMISSION') || nom.includes('NotAllowed')) {
      return type === 'VIDEO'
        ? 'Autorisez le micro et la caméra dans le navigateur.'
        : 'Autorisez le micro dans le navigateur.';
    }
    if (nom.includes('NOT_FOUND') || nom.includes('NotFound')) {
      return type === 'VIDEO' ? 'Aucune caméra ou micro détecté.' : 'Aucun micro détecté.';
    }
    return "La connexion de l'appel a échoué.";
  }

  // Petite sonnerie générée par le navigateur (pas de fichier audio à héberger)
  private demarrerSonnerie(sens: 'entrante' | 'sortante'): void {
    this.arreterSonnerie();
    try {
      const ctx = new AudioContext();
      const bip = () => {
        const notes = sens === 'entrante' ? [880, 660] : [440];
        notes.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.frequency.value = freq;
          gain.gain.value = 0.06;
          osc.connect(gain).connect(ctx.destination);
          const debut = ctx.currentTime + i * 0.25;
          osc.start(debut);
          osc.stop(debut + (sens === 'entrante' ? 0.22 : 0.9));
        });
      };
      bip();
      this.sonnerie = { ctx, timer: setInterval(bip, sens === 'entrante' ? 1500 : 3000) };
    } catch {
      this.sonnerie = null; // pas de son possible : l'appel fonctionne quand même
    }
  }

  private arreterSonnerie(): void {
    if (!this.sonnerie) return;
    clearInterval(this.sonnerie.timer);
    this.sonnerie.ctx.close().catch(() => {});
    this.sonnerie = null;
  }
}

