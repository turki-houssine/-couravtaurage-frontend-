import { AssistantBoostQuota } from "./assistant-boost-quota";
import { AssistantBoostOffre } from "./assistant-boost-offre";

export interface AssistantBoostInfos {
    offre: AssistantBoostOffre;
    messagesParPack: number;
    maxPacksParAchat: number;
    quota: AssistantBoostQuota;
  }