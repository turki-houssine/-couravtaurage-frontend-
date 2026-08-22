export interface AssistantChatResponse {
  conversationId: number;

  // Texte à afficher dans la bulle de chat
  reponse: string;

  // 'MESSAGE' | 'CONFIRMATION_REQUIRED' | 'FORMULAIRE_REQUIS'
  type: 'MESSAGE' | 'CONFIRMATION_REQUIRED' | 'FORMULAIRE_REQUIS';

  // Rempli uniquement si type === 'CONFIRMATION_REQUIRED'
  actionId?: string;
  actionApercu?: { [key: string]: any };

  // Rempli uniquement si type === 'FORMULAIRE_REQUIS'
  formulaire?: 'TRAJET' | 'VEHICULE';
  donneesFormulaire?: { [key: string]: any };
}