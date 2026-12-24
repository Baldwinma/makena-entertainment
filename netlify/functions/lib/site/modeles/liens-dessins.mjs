// Dessins de la page /links (maquette « Courant ») : icônes au trait, vagues, rubans, ruban du groupe. Aucun contenu ici.
const trait = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const ICONES = {
  instagram: trait('<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><path d="M16.7 7.3h.01"/>'),
  tiktok: trait('<path d="M13 4v11.5a3.5 3.5 0 1 1-3.5-3.5M13 4c.3 3 2.2 4.8 5 5"/>'),
  snapchat: trait('<path d="M12 4c3 0 4.5 2 4.5 4.800V11l2 .6-2 1.600c.5 1.8 1.7 2.8 3.5 3.300l-3 1-.6 1.500c-1.8-.4-2.7 1-4.4 1s-2.6-1.4-4.4-1L7 17.500l-3-1c1.8-.5 3-1.5 3.5-3.300l-2-1.6 2-.6V8.800C7.5 6 9 4 12 4z"/>'),
  whatsapp: trait('<path d="M12 3a9 9 0 0 0-7.8 13.500L3 21l4.6-1.200A9 9 0 1 0 12 3z"/><path d="M9 8.500c0 3.5 3 6.5 6.5 6.500l1-2-2.2-1-1 1c-1.3-.6-2-1.3-2.6-2.600l1-1L10.7 7z" stroke-width="1.3"/>'),
  eventbrite: trait('<path d="M7.2 12.600h9.600a4.8 4.8 0 1 0-1.5 3.4" stroke-width="2.4"/>'),
  facebook: trait('<path d="M14.5 8H13a2 2 0 0 0-2 2v10M8 13h6"/><circle cx="12" cy="12" r="9"/>'),
  youtube: trait('<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M10.5 9.500l4 2.5-4 2.500z"/>'),
  lien: trait('<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>'),
};
export const BILLET = trait('<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 3"/>');
export const FLECHE = trait('<path d="M6 12h12M13 7l5 5-5 5"/>');
export const REPERE = trait('<path d="M12 21s7-6.5 7-11.500A7 7 0 0 0 5 9.500C5 14.5 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>');
ICONES.shotgun = BILLET;

/* l'adresse dit le réseau : rien à choisir dans l'Admin */
const HOTES = [[/(^|\.)instagram\.com$/, 'instagram'], [/(^|\.)tiktok\.com$/, 'tiktok'], [/(^|\.)snapchat\.com$/, 'snapchat'], [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
  [/(^|\.)eventbrite\.[a-z.]+$/, 'eventbrite'], [/(^|\.)shotgun\.live$/, 'shotgun'], [/(^|\.)(facebook\.com|fb\.com)$/, 'facebook'], [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube']];
export function reseauDe(url, icone) {
  if (icone && icone !== 'lien' && Object.hasOwn(ICONES, icone)) return icone;
  let hote = '';
  try { hote = new URL(url).hostname.toLowerCase(); } catch { /* chemin interne : icône de lien */ }
  return (HOTES.find(([re]) => re.test(hote)) || [null, 'lien'])[1];
}

/* deux périodes : la vague tourne sans couture ; h : épaisseur ajoutée sous la vague */
const VAGUE = 'V18C50 -4 100 -4 150 14S250 36 300 18S400 -4 450 14S550 36 600 18';
const onde = (c = '', h = 0) => `<svg${c ? ` class="${c}"` : ''} viewBox="0 0 600 ${34 + h}" preserveAspectRatio="none"><path d="M0 ${34 + h}${VAGUE}V${34 + h}z"/></svg>`;
/** Fond en biais bordé d'une vague ; `couleurs` : les trois couleurs du logo passent devant lui. */
export const fond = couleurs => `<span class="lk-fd" aria-hidden="true">${couleurs ? onde('q1', 55) + onde('q2', 35) + onde('q3', 16) : ''}${onde()}</span>`;

/* bord de la photo : il part 24 au-dessus du cadre et finit 24 dessous, coupé net sous l'en-tête et sous les vagues */
const BORD = 'M74 -24L58 0C46 18 54 36 48 53S20 98 18 130S7 176 2 200L-3 224';
export const RUBANS = `<svg class="lk-rb" viewBox="0 0 100 200" preserveAspectRatio="none" aria-hidden="true">${[[-7.5, 'k1'], [-4.3, 'k2'], [-1.1, 'k3']].map(([x, k]) => `<path vector-effect="non-scaling-stroke" transform="translate(${x} 0)" d="${BORD}" style="stroke:var(--${k})"/>`).join('')}</svg>`;
export const RUBAN_GROUPE = '<svg class="lk-rg" viewBox="0 0 390 230" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="lk-dg" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="215"><stop offset=".22" stop-color="#FF8A1F"/><stop offset=".62" stop-color="#8DBA4E"/><stop offset=".85" stop-color="#10B5B0"/></linearGradient></defs><path pathLength="1" d="M430 30C300 20 60 20 30 80S180 200 430 205"/></svg>';
