/** Villes mises en avant pour les pages « Covoiturage X → Y » (référencement Google). */
export const VILLES_POPULAIRES: { slug: string; nom: string }[] = [
  { slug: 'tunis', nom: 'Tunis' },
  { slug: 'sousse', nom: 'Sousse' },
  { slug: 'sfax', nom: 'Sfax' },
  { slug: 'nabeul', nom: 'Nabeul' },
  { slug: 'kelibia', nom: 'Kélibia' },
  { slug: 'hammamet', nom: 'Hammamet' },
  { slug: 'monastir', nom: 'Monastir' },
  { slug: 'mahdia', nom: 'Mahdia' },
  { slug: 'bizerte', nom: 'Bizerte' },
  { slug: 'kairouan', nom: 'Kairouan' },
  { slug: 'gabes', nom: 'Gabès' },
  { slug: 'djerba', nom: 'Djerba' },
];

export function nomVille(slug: string | null | undefined): string {
  if (!slug) return '';
  const connue = VILLES_POPULAIRES.find((v) => v.slug === slug.toLowerCase());
  if (connue) return connue.nom;
  return slug
    .split('-')
    .map((m) => m.charAt(0).toUpperCase() + m.slice(1))
    .join(' ');
}

/** Paires de villes proposées en liens (Tunis ↔ chaque ville, puis quelques axes du Sahel et du Cap Bon). */
export const AXES_POPULAIRES: [string, string][] = [
  ...VILLES_POPULAIRES.filter((v) => v.slug !== 'tunis').map((v) => ['tunis', v.slug] as [string, string]),
  ...VILLES_POPULAIRES.filter((v) => v.slug !== 'tunis').map((v) => [v.slug, 'tunis'] as [string, string]),
  ['sousse', 'sfax'],
  ['sfax', 'sousse'],
  ['sousse', 'monastir'],
  ['nabeul', 'kelibia'],
  ['kelibia', 'nabeul'],
  ['nabeul', 'sousse'],
  ['hammamet', 'sousse'],
  ['sfax', 'gabes'],
  ['gabes', 'djerba'],
];
