import { FormulaireTrajet } from "./formulaire-trajet";
import { FormulaireVehicule } from "./formulaire-vehicule";
import { ContenuParse } from "./contenu-parse";

export interface AssistantMessageVM {

  role: 'user' | 'assistant';
  contenu: string;
  contenuParse?: ContenuParse; // 👈 AJOUTÉ : réponse "liste de trajets" déjà analysée, affichée en cartes
  type?: 'MESSAGE' | 'CONFIRMATION_REQUIRED' | 'FORMULAIRE_REQUIS';
  actionId?: string;
  actionApercu?: { [key: string]: any };
  actionResolue?: boolean;   // true une fois que l'utilisateur a répondu à la confirmation
  actionConfirmee?: boolean; // true = confirmée, false = annulée
  estVocal?: boolean;        // true si ce message utilisateur provient d'un enregistrement audio

  // ── Formulaire inline (trajet / véhicule) ──
  formulaire?: 'TRAJET' | 'VEHICULE';
  formulaireResolu?: boolean;   // true une fois soumis / supprimé (ou annulé)
  formulaireEnvoi?: boolean;    // true pendant l'appel réseau de création/modification/suppression
  formulaireErreur?: string | null;
  donneesTrajet?: FormulaireTrajet;
  donneesVehicule?: FormulaireVehicule;
}