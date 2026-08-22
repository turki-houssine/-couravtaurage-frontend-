import { AssistantMessageVM } from "./assistant-message-vm";


export interface ConversationVM {

    id: number | null;   // null tant que le backend n'a pas encore attribué d'id (1er message pas envoyé)
    cleLocale: string;   // clé stable côté front, utilisée pour le *ngFor avant que l'id existe
    titre: string;
    messages: AssistantMessageVM[];
    messagesCharges?: boolean; // true une fois l'historique récupéré depuis le backend
  }