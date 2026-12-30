// Ce qu'un e-mail d'annonce montre d'une page publiée : nom, dates, lieu, photos, soirées, prix affichés. Lecture seule.
import { lireIndex, chargerPage, VENTE } from './contenu.mjs';
import { dateLongue, horaire, jour, JOURS, MOIS, periode } from './format.mjs';

const GENRES = ['festival', 'evenement', 'voyage'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PHOTOS_MAX = 24;

const jourCourt = iso => { const t = jour(iso); return `${JOURS[t.js]}, ${MOIS[t.m - 1]} ${t.j}`; };
const lieuPays = (lieu, pays) => (pays && !lieu.toLowerCase().includes(pays.toLowerCase()) ? [lieu, pays].filter(Boolean).join(', ') : lieu);
const unique = l => [...new Set(l.filter(x => typeof x === 'string' && x.trim()))];

/** Page chargée → fiche ; null si ses dates sont illisibles ou passées. */
export function ficheMail({ page, contenu: d }, aujourdhui) {
  const debut = d.debut && DATE.test(d.debut) ? d.debut : DATE.test(d.date || '') ? d.date : '', fin = DATE.test(d.fin || '') ? d.fin : debut;
  if (!debut || fin < aujourdhui) return null;
  const genre = page.modele, vente = VENTE[genre](d) || null;
  const soirees = (d.evenements || []).filter(ev => DATE.test(ev.date || '') && ev.date >= aujourdhui)
    .map(ev => ({ id: String(ev.id || ''), nom: String(ev.nom || ''), date: jourCourt(ev.date), photo: ev.photo || '', billet: ev.billet_id || '', lien: `${page.chemin}#soiree-${ev.id}` }));
  return {
    slug: d.slug, genre, chemin: page.chemin, nom: String(d.ville && genre === 'festival' ? d.ville : d.nom || d.titre || ''), debut, fin, dates: periode(debut, fin),
    lieu: lieuPays(String((genre === 'festival' ? d.ville : d.lieu || d.ville) || ''), String(d.pays || '')), vend: !!vente, billets: unique(vente?.billets || []),
    photos: unique([d.notif_photo, d.photo_haut || d.photo, ...soirees.map(s => s.photo), ...(d.galerie || []).map(g => g && g.photo)]).slice(0, PHOTOS_MAX), soirees,
    passes: genre === 'festival' ? ((d.packages && d.packages.liste) || []).map(p => ({ id: p.billet_id, nom: String(p.nom || '') })).filter(p => p.id) : [],
    tarifs: genre === 'voyage' ? ((d.tarifs && d.tarifs.liste) || []).map(c => ({ id: c.billet_id || '', nom: String(c.nom || ''), prix: String(c.prix || ''), unite: String(c.unite || '').replace(/^\/\s*/, 'per ') })) : [],
  };
}

/** Pages publiées à venir, les plus proches d'abord. Page illisible : ignorée. */
export async function pagesMail(lireReglage, { slugs = null, aujourdhui = new Date().toISOString().slice(0, 10) } = {}) {
  const index = (await lireIndex(lireReglage)).filter(p => GENRES.includes(p.modele) && p.statut === 'publie');
  const lues = await Promise.all(index.map(p => chargerPage({ id: p.id, lireReglage }).catch(e => { console.error('page illisible', p.id, e.message); return null; })));
  return lues.filter(Boolean).map(x => ficheMail(x, aujourdhui)).filter(f => f && (!slugs || slugs.has(f.slug))).sort((a, b) => a.debut.localeCompare(b.debut) || GENRES.indexOf(a.genre) - GENRES.indexOf(b.genre));
}

const texte = v => (typeof v === 'string' ? v.trim() : '');
const artistes = l => (Array.isArray(l) ? l : []).map(x => texte(x && (x.nom || x.texte))).filter(Boolean);
const fiche = (ev, chemin) => ({ photo: texte(ev.photo), date: DATE.test(ev.date || '') ? dateLongue(ev.date) : '', heure: horaire(ev), lieu: texte(ev.lieu), adresse: texte(ev.adresse), tenue: texte(ev.tenue), artistes: artistes(ev.lineup), accroche: texte(ev.description || ev.accroche), chemin });

/** Map billet_id → ce qu'un e-mail de soirée montre (photo, date, heure, lieu, tenue, artistes), soirées passées comprises.
 *  La page de la soirée complète ce que le programme de la destination laisse vide. */
export async function fichesSoirees(lireReglage) {
  const index = (await lireIndex(lireReglage)).filter(p => ['evenement', 'festival'].includes(p.modele) && p.statut === 'publie');
  const pages = (await Promise.all(index.map(p => chargerPage({ id: p.id, lireReglage, sansLiens: p.modele === 'evenement' }).catch(e => { console.error('page illisible', p.id, e.message); return null; })))).filter(Boolean);
  const cartes = new Map(), propres = new Map();
  for (const { page, contenu: d } of pages) {
    if (page.modele === 'evenement') { if (d.billet_id) propres.set(d.billet_id, fiche(d, page.chemin)); continue; }
    for (const ev of d.evenements || []) for (const id of [ev.billet_id, ...(ev.autres_billets || []).map(b => b && b.billet_id)]) if (id && !cartes.has(id)) cartes.set(id, fiche(ev, `${page.chemin}#soiree-${ev.id}`));
  }
  for (const [id, p] of propres) { const c = cartes.get(id); cartes.set(id, c ? Object.fromEntries(Object.keys(c).map(k => [k, c[k].length ? c[k] : p[k]])) : p); }
  return cartes;
}
