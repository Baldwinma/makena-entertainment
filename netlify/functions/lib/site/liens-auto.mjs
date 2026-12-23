/* Page Liens (/links) : chaque destination et voyage publié donne sa ligne, les soirées ★ vont au dos de la carte.
   Les réglages saisis dans l'Admin ne changent que l'affichage sur /links (champ vide = valeur de la page). */
import { periodeCourte, horaire, MOIS } from './format.mjs';
import { programmeAuto } from './programme-auto.mjs';
import { lienSur } from './echappe.mjs';

const PAR_DEFAUT = 3;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const plein = v => typeof v === 'string' && v.trim() !== '';
const photosDe = l => (Array.isArray(l) ? l.map(p => (typeof p === 'string' ? p : p && p.image)).filter(plein) : []);
const datesDe = (debut, fin) => (DATE.test(debut || '') ? `${periodeCourte(debut, fin)}, ${String(fin || debut).slice(0, 4)}` : '');

function soiree(ev, chemin) {
  const [, m, j] = String(ev.date).split('-');
  return { id: ev.id, jour: j, mois: MOIS[Number(m) - 1].toUpperCase(), nom: ev.nom || '', horaire: horaire(ev), lien: lienSur(ev.page) || `${chemin}#programme` };
}

function ligne(d, r, soirees, auj, plus) {
  const festival = d._modele === 'festival';
  const nom = plein(r.nom) ? r.nom : (festival ? d.ville : (d.titre || d.lieu)) || '';
  const fin = d.fin || d.debut;
  const passe = fin < auj || d.statut === 'passe';
  const possibles = festival
    ? programmeAuto(d, [d._chemin, ...(d._anciens || [])], soirees || {}).filter(ev => ev && ev.id && DATE.test(ev.date || '') && ev.date >= auj).map(ev => soiree(ev, d._chemin))
    : [];
  const photos = photosDe(r.photos);
  return {
    ref: d._id, auto: true, modele: d._modele, debut: d.debut, nom,
    dates: plein(r.dates) ? r.dates : datesDe(d.debut, d.fin),
    sous_titre: r.sous_titre || '',
    photos: photos.length ? photos : [festival ? d.photo_haut : d.photo].filter(plein),
    lien: lienSur(r.lien) || d._chemin,
    bouton: plein(r.bouton) ? r.bouton : plus.replace('{name}', nom),
    /* aucune ★ choisie dans l'Admin : les 3 prochaines soirées */
    avant: Array.isArray(r.avant) && r.avant.length ? possibles.filter(s => r.avant.includes(s.id)) : possibles.slice(0, PAR_DEFAUT),
    possibles,
    visible: r.visible !== false && !passe,
    valide: r.valide === true, passe, absente: false,
    ordre: Number.isFinite(r.ordre) ? r.ordre : null,
  };
}

function annonce(a, i) {
  return {
    ref: `annonce-${i}`, auto: false, modele: 'annonce', debut: DATE.test(a.debut || '') ? a.debut : '', nom: a.nom || '',
    dates: a.dates || datesDe(a.debut, a.fin), sous_titre: a.sous_titre || '', photos: photosDe(a.photos),
    lien: lienSur(a.lien) || '', bouton: a.bouton || '', avant: [], possibles: [],
    visible: a.visible !== false && !!lienSur(a.lien), valide: a.valide === true, passe: false, absente: false,
    ordre: Number.isFinite(a.ordre) ? a.ordre : null,
  };
}

const parOrdre = (a, b) => (a.ordre ?? Infinity) - (b.ordre ?? Infinity) || String(a.debut || '9').localeCompare(String(b.debut || '9'));

function liens(liste, tout) {
  const l = (Array.isArray(liste) ? liste : []).filter(Boolean).map(x => ({ ...x, url: lienSur(x.url) || '' }));
  return tout ? l : l.filter(x => x.url && x.visible !== false && x.valide === true);
}

/**
 * contenu : page Liens (réglages Admin) ; pages : pages festival/voyage publiées (pagesLiees) ;
 * soirees : pages soirée publiées ; auj : 'YYYY-MM-DD'. `tout` : l'Admin voit aussi les lignes masquées, passées, absentes.
 */
export function liensAuto(contenu, pages, soirees, auj = new Date().toISOString().slice(0, 10), { tout = false } = {}) {
  const c = contenu || {};
  const reglages = (Array.isArray(c.destinations) ? c.destinations : []).filter(r => r && plein(r.ref));
  const parRef = new Map(reglages.map(r => [r.ref, r]));
  const sources = Object.values(pages || {}).filter(d => d && (d._modele === 'festival' || d._modele === 'voyage') && d._id && DATE.test(d.debut || ''));
  const vues = new Set(sources.map(d => d._id));
  const auto = sources.map(d => ligne(d, parRef.get(d._id) || {}, soirees, auj, plein(c.textes?.plus) ? c.textes.plus : 'More {name}'));
  const absentes = reglages.filter(r => !vues.has(r.ref)).map(r => ({
    ref: r.ref, auto: true, modele: '', debut: '', nom: r.nom || r.ref, dates: r.dates || '', sous_titre: r.sous_titre || '',
    photos: photosDe(r.photos), lien: lienSur(r.lien) || '', bouton: r.bouton || '', avant: [], possibles: [],
    visible: false, valide: r.valide === true, passe: false, absente: true, ordre: Number.isFinite(r.ordre) ? r.ordre : null }));
  const annonces = (Array.isArray(c.annonces) ? c.annonces : []).filter(Boolean).map(annonce);
  const toutes = [...auto, ...annonces, ...(tout ? absentes : [])].sort(parOrdre);
  const destinations = tout ? toutes : toutes.filter(d => d.visible && (d.auto || d.valide));
  return { destinations, externes: liens(c.externes, tout), reseaux: liens(c.reseaux, tout) };
}
