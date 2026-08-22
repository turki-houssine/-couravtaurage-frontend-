import { TrajetAvecPrixDto } from "./trajet-avec-prix-dto";


export interface RechercheLangageTrajetResult {
    texteDepartOriginal: string;
    texteArriveeOriginal: string;
    lieuDepartInterprete: string;
    lieuArriveeInterprete: string;
    latDepart: number;
    lngDepart: number;
    latArrivee: number;
    lngArrivee: number;
    trajets: TrajetAvecPrixDto[];
  }