// Saisie gardée puis restaurée sur un contenu que quelqu'un d'autre a changé entre-temps :
// seuls les champs modifiés ici sont reposés, le travail de l'autre reste. Même champ changé des deux côtés : la saisie d'ici gagne.
const objet = v => !!v && typeof v === 'object' && !Array.isArray(v);
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* ce qui reconnaît une ligne de liste d'une version à l'autre (soirée, séjour, billet, adresse…) */
const CLES = ['code', 'id', 'cle', 'billet', 'email', 'lien', 'href', 'nom', 'titre'];
function cleDe(...listes) {
  return CLES.find(k => listes.every(l => l.every(x => objet(x) && typeof x[k] === 'string' && x[k]) && new Set(l.map(x => x[k])).size === l.length));
}
function suivre(change, depart, autre) {
  const prises = new Set();
  return change.map(x => { const j = depart.findIndex((y, i) => !prises.has(i) && egal(x, y)); if (j < 0) return x; prises.add(j); return autre[j]; });
}
function listes(depart, ici, actuel) {
  const k = cleDe(depart, ici, actuel);
  if (!k) {
    if (depart.length === ici.length && ici.length === actuel.length) return ici.map((x, i) => fusionner(depart[i], x, actuel[i]));
    /* lignes ajoutées ou retirées d'un seul côté : celles que ce côté n'a pas touchées prennent la version de l'autre */
    if (actuel.length === depart.length) return suivre(ici, depart, actuel);
    return ici.length === depart.length ? suivre(actuel, depart, ici) : ici;
  }
  const par = l => new Map(l.map(x => [x[k], x])), d = par(depart), a = par(actuel), m = par(ici);
  const gardees = ici.filter(x => a.has(x[k]) || !d.has(x[k]) || !egal(x, d.get(x[k]))) /* retirée par l'autre et pas touchée ici : reste retirée */
    .map(x => (a.has(x[k]) ? fusionner(d.get(x[k]), x, a.get(x[k])) : x));
  return [...gardees, ...actuel.filter(x => !m.has(x[k]) && !d.has(x[k]))]; /* ajoutée par l'autre */
}
/** depart : contenu ouvert ici ; ici : saisie gardée ; actuel : contenu d'aujourd'hui. Rend le contenu à montrer. */
export function fusionner(depart, ici, actuel) {
  if (depart === undefined || egal(actuel, depart)) return ici;
  if (egal(ici, depart)) return actuel;
  if (objet(depart) && objet(ici) && objet(actuel)) {
    const r = { ...actuel };
    for (const k of Object.keys(ici)) r[k] = fusionner(depart[k], ici[k], actuel[k]);
    return r;
  }
  return [depart, ici, actuel].every(Array.isArray) ? listes(depart, ici, actuel) : ici;
}
/** Saisie gardée avec son point de départ ; les anciennes copies (contenu seul) se lisent encore. */
export const aGarder = (depart, contenu) => ({ __depart: depart, contenu });
export const reposer = (garde, actuel) => (garde && Object.hasOwn(garde, '__depart') ? fusionner(garde.__depart, garde.contenu, actuel) : garde);
