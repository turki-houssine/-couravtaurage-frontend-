export interface MessageBackend {
    role: string; // "USER" | "ASSISTANT"
    contenu: string;
    dateEnvoi: string;
  }
