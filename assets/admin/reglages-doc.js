// Réglages : les documents « site:… » ouverts (contenu, version), partagés par tous les onglets.
// Une seule barre « pas encore enregistré » pour tout : rien n'est perdu en changeant d'onglet.
import { aGarder, reposer } from './fusion.js';
const cles = chemin => chemin.split(/\.|\[(\d+)\]/).filter(x => x !== undefined && x !== '').map(x => (/^\d+$/.test(x) ? Number(x) : x));
export const lireChemin = (o, chemin) => cles(chemin).reduce((a, k) => (a == null ? undefined : a[k]), o);
/** Copie de `o` avec `v` au chemin donné (l'original ne change pas). */
export function avec(o, chemin, v) {
  const suite = Array.isArray(chemin) ? chemin : cles(chemin);
  if (!suite.length) return v;
  const [k, ...reste] = suite, copie = Array.isArray(o) ? [...o] : { ...o };
  copie[k] = avec(copie[k] ?? (typeof reste[0] === 'number' ? [] : {}), reste, v);
  return copie;
}

export const REPRISE = 'reglages';
const NOMS = ['ambassadeurs', 'invitations', 'fenetre_paiement', 'emails', 'sejours', 'textes', 'meta'];

export function creerMagasin({ api, reprises, surEtat = () => {} }) {
  const docs = new Map(); // nom → { schema, contenu, version, depart }
  const ecoute = new Set();
  const gardes = new Map(); // saisie gardée sur l'appareil, par document
  const sale = nom => { const d = docs.get(nom); return !!d && JSON.stringify(d.contenu) !== d.depart; };
  const sales = () => [...docs.keys()].filter(sale);
  const prevenir = (nom, anime) => { surEtat(sales().length > 0); for (const f of ecoute) f(nom, anime); };

  /* saisie gardée (session expirée, conflit) : un document par clé autrefois, tous ensemble maintenant */
  for (const [nom, c] of Object.entries(reprises?.lire(REPRISE) || {})) if (NOMS.includes(nom)) gardes.set(nom, c);
  for (const nom of NOMS) { const c = reprises?.lire('reglage:' + nom); if (c && !gardes.has(nom)) gardes.set(nom, c); }
  const oublier = () => { reprises?.oublier(REPRISE); for (const n of NOMS) reprises?.oublier('reglage:' + n); };
  reprises?.suivre(REPRISE, () => Object.fromEntries(sales().map(n => [n, aGarder(JSON.parse(docs.get(n).depart), docs.get(n).contenu)])));

  async function lire(nom) {
    if (docs.has(nom)) return docs.get(nom);
    const r = await api('?action=reglage&nom=' + nom);
    if (!docs.has(nom)) docs.set(nom, { schema: r.schema, contenu: r.contenu, version: r.version, depart: JSON.stringify(r.contenu) });
    return docs.get(nom);
  }

  return {
    lire, sale, sales, noms: NOMS,
    doc: nom => docs.get(nom),
    valeur: (nom, chemin) => lireChemin(docs.get(nom)?.contenu, chemin),
    depart: (nom, chemin) => lireChemin(JSON.parse(docs.get(nom).depart), chemin),
    /** Remplace le contenu ; `anime` : les valeurs affichées vont de l'ancienne à la nouvelle. */
    poser(nom, contenu, { anime = false } = {}) { const d = docs.get(nom); docs.set(nom, { ...d, contenu }); prevenir(nom, anime); },
    changer(nom, chemin, v) { const d = docs.get(nom); docs.set(nom, { ...d, contenu: avec(d.contenu, chemin, v) }); prevenir(nom, false); },
    annuler() { for (const nom of sales()) { const d = docs.get(nom); docs.set(nom, { ...d, contenu: JSON.parse(d.depart) }); prevenir(nom, true); } },
    ecouter(f) { ecoute.add(f); return () => ecoute.delete(f); },
    /** Enregistre chaque document modifié. Un refus porte le nom du document ; ce qui est tapé pendant l'envoi reste à enregistrer. */
    async enregistrer() {
      for (const nom of sales()) {
        const { contenu, version } = docs.get(nom);
        let r;
        try { r = await api('', { action: 'reglage', nom, contenu, version }); } catch (e) { e.reglage = nom; throw e; }
        docs.set(nom, { ...docs.get(nom), version: r.version, depart: JSON.stringify(contenu) });
      }
      if (!sales().length) oublier();
      prevenir(null, false);
    },
    aReprendre: () => gardes.size > 0,
    async reprendre() {
      for (const [nom, contenu] of [...gardes]) { const d = await lire(nom); this.poser(nom, reposer(contenu, d.contenu), { anime: true }); }
      gardes.clear(); oublier();
    },
  };
}
