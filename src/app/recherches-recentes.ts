/** 🕘 Recherches récentes, gardées sur le téléphone de l'utilisateur (5 au maximum). */
export interface RechercheRecente {
  depart: string;
  arrivee: string;
}

const CLE = 'recherchesRecentes';
const MAX = 5;

export function lireRecherchesRecentes(): RechercheRecente[] {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE) || '[]');
    return Array.isArray(brut) ? brut.slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function enregistrerRecherche(depart: string, arrivee: string): void {
  const d = depart.trim();
  const a = arrivee.trim();
  if (!d || !a) return;
  const memeTrajet = (r: RechercheRecente) =>
    r.depart.toLowerCase() === d.toLowerCase() && r.arrivee.toLowerCase() === a.toLowerCase();
  const liste = [{ depart: d, arrivee: a }, ...lireRecherchesRecentes().filter((r) => !memeTrajet(r))];
  try {
    localStorage.setItem(CLE, JSON.stringify(liste.slice(0, MAX)));
  } catch {
    /* stockage plein ou désactivé : pas grave */
  }
}

export function effacerRecherchesRecentes(): void {
  try {
    localStorage.removeItem(CLE);
  } catch {
    /* rien */
  }
}
