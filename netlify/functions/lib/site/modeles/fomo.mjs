// Phrase d'urgence d'une soirée : une seule saisie (page de la soirée), montrée dans The Programme et en haut de la landing.
const L = (fr, en) => ({ fr, en });
export const FOMO_MAX = 70;

export const CHAMPS_FOMO = [
  { cle: 'fomo', type: 'texte', max: FOMO_MAX, libelle: L('Phrase d’urgence (FOMO)', 'Urgency line (FOMO)'),
    aide: L('Mise en avant dans The Programme et en haut de la landing. Toujours vraie. Ex. « €15 until Sunday 31 January ». Vide : rien.', 'Highlighted in The Programme and at the top of the landing. Always true. E.g. “€15 until Sunday 31 January”. Empty: nothing.') },
  { cle: 'fomo_fin', type: 'date', libelle: L('Phrase affichée jusqu’au (inclus)', 'Show the line until (included)'),
    aide: L('Le lendemain, la phrase disparaît toute seule. Vide : jusqu’au jour de la soirée. Ne change pas le prix.', 'The next day, the line goes away by itself. Empty: until the day of the party. Does not change the price.') },
];

/** La phrase à montrer aujourd'hui, ou '' : vide, date de fin dépassée, soirée passée. Dates en UTC, comme le reste du site. */
export function phraseFomo(d, auj = new Date().toISOString().slice(0, 10)) {
  const texte = String(d.fomo || '').trim();
  if (!texte || d.statut === 'passe') return '';
  return [d.fomo_fin, d.date].some(x => x && x < auj) ? '' : texte;
}
