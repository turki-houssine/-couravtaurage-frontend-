export interface AssistantBoostQuota {
    limiteParJour: number;
    utilises: number;
    bonusRestant: number;
    /** Messages gratuits restants aujourd'hui + bonus */
    restants: number;
    /** Secondes avant la recharge de minuit (« Recharge dans ») */
    secondesAvantReset: number;
  }