// Page /trips : un voyage n'est saisi qu'une fois, sur sa page voyage. La liste en reprend les dates et le statut,
// et ajoute d'elle-même les voyages publiés qu'elle ne cite pas encore. Les textes de la carte saisis à la main restent.
import { normaliser } from './contenu.mjs';
import { statutDuJour } from './dates-passees.mjs';

const SITE = /^https?:\/\/(www\.)?makenaevents\.com(?=\/|$)/i;
const chemin = l => (typeof l === 'string' && l.trim().startsWith('/') || SITE.test(String(l || '').trim()) ? normaliser(l.trim().replace(SITE, '')) : '');
const plein = v => v != null && v !== '';
const montant = p => { const n = parseFloat(String(p || '').replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : Infinity; };

/** Prix « à partir de » d'une page voyage : le moins cher de ses chambres, tel qu'affiché (« ~$850 »). */
function prixDes(p) {
  const l = ((p.tarifs && p.tarifs.liste) || []).filter(c => plein(c.prix) && montant(c.prix) < Infinity);
  return l.length ? l.reduce((a, b) => (montant(b.prix) < montant(a.prix) ? b : a)).prix : '';
}

/** Carte complète tirée d'une page voyage (pour un voyage que la liste ne cite pas encore). */
const carte = p => ({ titre: p.titre, lieu: p.lieu || p.pays || '', debut: p.debut, fin: p.fin, statut: p.statut, age_min: p.age_min, age_affiche: p.age_affiche === true,
  prix_des: prixDes(p), texte: p.accroche || '', photo: p.photo, photo_alt: p.photo_alt || p.titre, lien: p._chemin });

/** Voyages de la page /trips : lignes liées à une page voyage publiée mises à jour (dates, statut, âge ; vides complétés),
 *  pages absentes ajoutées. Sans page voyage publiée, la liste saisie est rendue telle quelle. */
export function voyagesAuto(liste, pages) {
  const saisis = (liste && liste.voyages) || [];
  const parChemin = new Map(Object.values(pages || {}).filter(p => p && p._chemin && /^\d{4}-\d{2}-\d{2}$/.test(p.debut || '')).map(p => [normaliser(p._chemin), p]));
  if (!parChemin.size) return saisis.map(v => statutDuJour('voyage', v));
  const vus = new Set();
  const lies = saisis.map(v => {
    const p = parChemin.get(chemin(v.lien));
    if (!p) return v;
    vus.add(normaliser(p._chemin));
    const c = carte(p);
    const vides = Object.fromEntries(Object.entries(c).filter(([k, x]) => !plein(v[k]) && plein(x)));
    return { ...v, ...vides, debut: p.debut, fin: p.fin || v.fin, statut: p.statut || v.statut, ...(plein(p.age_min) ? { age_min: p.age_min } : {}), age_affiche: p.age_affiche === true };
  });
  const ajouts = [...parChemin.entries()].filter(([k]) => !vus.has(k)).map(([, p]) => carte(p));
  return [...lies, ...ajouts].map(v => statutDuJour('voyage', v));
}
