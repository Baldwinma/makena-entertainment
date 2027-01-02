// Accueil, bloc « Group trips » : affiché seulement si l'admin l'allume. Chaque voyage publié à venir y a sa carte,
// reprise de sa page voyage (une seule saisie). Une ligne saisie dont le bouton mène à une page garde ses textes.
import { normaliser } from './contenu.mjs';
import { dernierJour } from './dates-passees.mjs';

const SITE = /^https?:\/\/(www\.)?makenaevents\.com(?=\/|$)/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const chemin = h => normaliser(String(h || '').trim().replace(SITE, '') || '/');
const plein = x => x != null && x !== '';

const carte = p => ({ titre: p.titre, lieu: p.lieu || p.pays || '', debut: p.debut, fin: p.fin || '', accroche: p.accroche || '',
  badge: '', photo: p.photo || '', statut: p.statut || '', bouton: { texte: '', href: p._chemin } });

/** Contenu de l'accueil avec ses voyages : inchangé si le bloc est éteint. */
export function voyagesAccueil(contenu, pages, auj = new Date().toISOString().slice(0, 10)) {
  if (!contenu.voyages_afficher) return contenu;
  const saisis = Array.isArray(contenu.voyages) ? contenu.voyages : [];
  const aVenir = Object.values(pages || {}).filter(p => p && p._chemin && DATE.test(p.debut || '') && (p.fin || p.debut) >= auj);
  const parChemin = new Map(aVenir.map(p => [normaliser(p._chemin), p]));
  const vus = new Set();
  const lies = saisis.map(l => {
    const p = parChemin.get(chemin(l.bouton && l.bouton.href));
    if (!p) return l;
    vus.add(normaliser(p._chemin));
    const c = carte(p);
    const vides = Object.fromEntries(Object.entries(c).filter(([k, x]) => k !== 'bouton' && !plein(l[k]) && plein(x)));
    return { ...l, ...vides, debut: p.debut, fin: p.fin || l.fin, statut: p.statut || l.statut };
  });
  const ajouts = [...parChemin.entries()].filter(([k]) => !vus.has(k)).map(([, p]) => carte(p))
    .sort((a, b) => a.debut.localeCompare(b.debut));
  return { ...contenu, voyages: [...lies, ...ajouts].filter(l => (dernierJour(l) || auj) >= auj) };
}
