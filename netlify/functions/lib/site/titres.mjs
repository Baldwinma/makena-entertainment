// Titres de section en « affiche » : majuscules, dernier mot en couleur, autocollant d'icône choisi d'après le titre, sur la même ligne.
// Appliqué par le moteur à chaque <h2> du contenu (sauf data-brut) : un titre saisi dans l'admin prend le style sans rien régler.

const ICONES = {
  billet: '<path d="M3 9V7a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2a3 3 0 0 0 0 6v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2a3 3 0 0 0 0-6z"/><path d="M14 6v2M14 11v2M14 16v2"/>',
  avion: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  passe: '<path d="M3 12a9 9 0 1 0 9-9 9.7 9.7 0 0 0-6.7 2.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  photo: '<path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.3" r="3.4"/>',
  bulle: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/><path d="M9.2 9a3 3 0 0 1 5.7 1c0 2-2.9 2.6-2.9 3.6"/><path d="M12 17h.01"/>',
  lettre: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  etoile: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1L3.2 9.4l6.1-.8z"/>',
  lieu: '<path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  note: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  lit: '<path d="M2 18V6M2 14h20v4M22 14v-2a3 3 0 0 0-3-3h-8v5"/><circle cx="6.5" cy="10.5" r="1.8"/>',
  calendrier: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  liste: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
  coeur: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 12 5.6 5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
  eclat: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
};
/* premier motif qui correspond ; l'ordre compte (« Content from past events » est une galerie avant d'être un passé) */
const REGLES = [
  [/content|vibe|photo|video|gallery|moments|look/i, 'photo'],
  [/question|faq|answer|ask|know|help/i, 'bulle'],
  [/past|last time|history|record|been|memor/i, 'passe'],
  [/list|sign|join|notif|newsletter|message|contact|write|touch|apply/i, 'lettre'],
  [/pass|package|vip|perk|included|covered|why|ambassador|reward/i, 'etoile'],
  [/programme|program|schedule|week looks|itinerary|agenda|when|plan your/i, 'calendrier'],
  [/where|venue|location|getting|map|stay|address/i, 'lieu'],
  [/line-?up|music|sound|artist|dj/i, 'note'],
  [/room|hotel|villa|price|rate|book/i, 'lit'],
  [/trip|travel|flight|destination|escape/i, 'avion'],
  [/coming|event|ticket|party|parties|night|festival|next/i, 'billet'],
  [/how|step|works|detail|rule|policy|term|refund|privacy/i, 'liste'],
  [/entertain|about|story|team|community|us\b/i, 'coeur'],
];
export const iconeDuTitre = texte => (REGLES.find(([r]) => r.test(String(texte))) || [null, 'eclat'])[1];
export const svgIcone = nom => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONES[nom] || ICONES.eclat}</svg>`;

const sansBalises = s => s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const decode = s => s.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (m, x) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" })[x]);

/* Largeur du titre en em (Unbounded 600, majuscules, approche -.035em) : la feuille de style en tire la taille qui tient sur une ligne. */
const LARGEURS = { A: 94, B: 87, C: 93, D: 92, E: 79, F: 76, G: 96, H: 93, I: 33, J: 80, K: 86, L: 76, M: 122, N: 96, O: 96, P: 80, Q: 96, R: 84, S: 83, T: 81, U: 87, V: 92, W: 135, X: 85, Y: 91, Z: 80, ' ': 25, '.': 29, ',': 29, "'": 26, '’': 29, '!': 31, ':': 32, '-': 37, '?': 69, 1: 51, 7: 74 };
export const largeurTitre = texte => { const t = [...String(texte).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')]; return Math.round(t.reduce((s, c) => s + (LARGEURS[c] ?? 96), 0) - 3.5 * t.length) / 100; };
/* au-delà, le titre est long : l'autocollant rétrécit pour lui laisser la place */
const LONG = 10.2;

/** Transforme chaque <h2> de `html` (sauf data-brut) en affiche. Le texte reste celui du titre, déjà échappé. */
export function affiche(html) {
  return String(html).replace(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/g, (tout, attrs, interieur) => {
    if (/\bdata-brut\b/.test(attrs)) return tout;
    const accent = interieur.match(/<(span|em|i)\b[^>]*>([\s\S]*?)<\/\1>\s*$/);
    let debut, fin;
    if (accent && sansBalises(interieur.slice(0, accent.index))) { debut = sansBalises(interieur.slice(0, accent.index)); fin = sansBalises(accent[2]); }
    else { const mots = sansBalises(interieur).split(' '); fin = mots.length > 1 ? mots.pop() : ''; debut = mots.join(' '); }
    const texte = `${debut}${fin ? ' ' + fin : ''}`;
    if (!texte) return tout;
    /* attributs gardés (id, classes d'apparition…) ; le style en ligne (marges d'avant) part avec l'ancien dessin */
    const a = attrs.replace(/\sstyle="[^"]*"/, '');
    /* les classes d'apparition (rv, fs-rv) passent au bloc : l'autocollant et le titre arrivent ensemble */
    const apparition = ((a.match(/\bclass="([^"]*)"/) || [])[1] || '').split(/\s+/).filter(c => /^(rv|fs-rv)$/.test(c));
    const sans = a.replace(/\bclass="([^"]*)"/, (m, c) => `class="${c.split(/\s+/).filter(x => x && !apparition.includes(x)).join(' ')}"`).replace(/\sclass=""/, '');
    const classes = /\bclass="/.test(sans) ? sans.replace(/\bclass="([^"]*)"/, (m, c) => `class="${c} mk-tt-h"`) : `${sans} class="mk-tt-h"`;
    const w = largeurTitre(decode(texte));
    return `<div class="mk-tt${w > LONG ? ' mk-tt--l' : ''}${apparition.map(c => ' ' + c).join('')}" style="--w:${w}"><div class="mk-tt-l"><span class="mk-tt-ic" aria-hidden="true">${svgIcone(iconeDuTitre(decode(texte)))}</span><h2${classes}>${debut}${fin ? ` <em>${fin}</em>` : ''}</h2></div></div>`;
  });
}
