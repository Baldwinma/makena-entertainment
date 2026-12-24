// Où sert chaque média ? Lu dans les pages, brouillons et réglages enregistrés, le contenu du dépôt et le code du site.
import { INDEX, DEFAUTS, IMAGES_CODE } from './defauts.gen.mjs';
import { MODELES } from './modeles/index.mjs';

export const valeurLue = l => (typeof l.value === 'string' ? l.value : JSON.stringify(l.value ?? ''));
const CITE = /envois\/([\w.-]+\.(?:webp|jpe?g|png|mp4|webm))|(images\/[\w./-]+\.(?:webp|jpe?g|png|mp4|webm))/gi;
const SOIREES = 'images/festival/portimao-2027/';
const lireIndex = (lignes, repli) => {
  const l = lignes.find(x => x.key === 'site:index');
  try { const v = l && JSON.parse(valeurLue(l)); return Array.isArray(v) && v.length ? v : repli; } catch { return repli; }
};

const cleDe = (envoi, site) => envoi || site.replace(/-800\.webp$/i, '.webp');
/** Endroit nommé d'une ligne « site:* » : la page, sinon le premier mot de la clé (la suite peut être un code privé). */
export const endroitDe = k => /^site:(?:page|brouillon):[a-z]{2}:(.+)$/.exec(k)?.[1] || String(k).replace(/^site:/, '').split(':')[0];

/** Numéro de la section de l'éditeur qui porte un champ (même découpage que assets/admin/formulaire.js). */
function sectionDe(schema, cle) {
  const google = c => c.cle.startsWith('seo_'), bloc = c => c.type === 'groupe' || c.type === 'liste', simples = schema.filter(c => !google(c) && !bloc(c));
  const famille = c => (['image', 'video'].includes(c.type) ? 'medias' : ['texte', 'texte_long', 'lien'].includes(c.type) ? 'essentiel' : 'date');
  const debut = simples.length >= 6 ? ['essentiel', 'date', 'medias'].filter(f => simples.some(c => famille(c) === f)) : simples.length ? ['page'] : [];
  const c = schema.find(x => x.cle === cle);
  if (!c) return 1;
  if (google(c)) return debut.length + schema.filter(bloc).length + 1;
  return bloc(c) ? debut.length + schema.filter(bloc).indexOf(c) + 1 : simples.length >= 6 ? debut.indexOf(famille(c)) + 1 : 1;
}

/** Champs d'un contenu qui citent un média : dire(clé du média, { champ: {fr, en}, element, section }). */
function reperer(schema, contenu, dire) {
  const suivre = (v, champs, noms, element, section) => {
    if (typeof v === 'string') { for (const [, envoi, site] of v.replace(/\\\//g, '/').matchAll(CITE)) dire(cleDe(envoi, site), { champ: { fr: noms.map(n => n.fr).join(' › '), en: noms.map(n => n.en).join(' › ') }, element, section }); return; }
    if (Array.isArray(v)) { v.forEach(x => suivre(x, champs, noms, (x && typeof x === 'object' && [x.nom, x.titre, x.ref].find(n => typeof n === 'string' && n)) || element, section)); return; }
    if (!v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      const c = champs?.find(y => y.cle === k);
      suivre(x, c?.champs, [...noms, c?.libelle || { fr: k, en: k }], element, section || sectionDe(schema, k));
    }
  };
  suivre(contenu, schema, [], '', 0);
}
const lireContenu = v => { try { const c = JSON.parse(v); return c && typeof c === 'object' ? c : {}; } catch { return {}; } };

/**
 * Le détail de usagesDe : média → [{ ou, page, etat, champ, element, section }].
 * page : identifiant à ouvrir dans l'éditeur ; etat : « brouillon » (pas en ligne), « archive », « absente » (plus dans la liste des pages) ou ''.
 */
export function lieuxDe(lignes, { index = INDEX, defauts = DEFAUTS } = {}) {
  const pages = lireIndex(lignes, index), lieux = {}, vues = new Set();
  const lire = (ou, contenu, { page = null, etat = '', schema = [] }) => reperer(schema, contenu, (cle, d) => {
    const l = Object.hasOwn(lieux, cle) ? lieux[cle] : (lieux[cle] = []);
    if (l.length < 20 && !l.some(x => x.ou === ou && x.champ.fr === d.champ.fr && x.element === d.element)) l.push({ ou, page, etat, ...d });
  });
  const dePage = (id, contenu, brouillon) => {
    const p = id === 'commun' ? { modele: 'commun', statut: 'publie' } : pages.find(x => x.id === id);
    const etat = !p ? 'absente' : p.statut === 'archive' ? 'archive' : brouillon || p.statut === 'brouillon' ? 'brouillon' : '';
    lire(id, contenu, { page: p ? id : null, etat, schema: MODELES[p?.modele || index.find(x => x.id === id)?.modele]?.schema || [] });
  };
  const tri = (a, b) => /^site:brouillon:/.test(a.key) - /^site:brouillon:/.test(b.key); /* en ligne d'abord */
  for (const l of [...lignes].sort(tri)) {
    const [, genre, id] = /^site:(page|brouillon):[a-z]{2}:(.+)$/.exec(l.key) || [];
    if (genre === 'page') vues.add(id);
    if (id) dePage(id, lireContenu(valeurLue(l)), genre === 'brouillon');
    else lire(endroitDe(l.key), lireContenu(valeurLue(l)), {});
  }
  for (const id of [...pages.map(p => p.id), 'commun']) if (defauts[id] && !vues.has(id)) dePage(id, defauts[id], false);
  return lieux;
}

/**
 * lignes : réglages « site:* » → { usages, titres }.
 * usages : nom d'un envoi, ou chemin d'une photo du site → pages (« brouillon:x » : pas encore en ligne, « modele » : code du site).
 */
export function usagesDe(lignes, { index = INDEX, defauts = DEFAUTS, code = IMAGES_CODE } = {}) {
  const pages = lireIndex(lignes, index), usages = {}, enregistrees = new Set();
  const noter = (texte, ou) => {
    for (const [, envoi, site] of texte.replace(/\\\//g, '/').matchAll(CITE)) {
      const cle = cleDe(envoi, site), l = Object.hasOwn(usages, cle) ? usages[cle] : (usages[cle] = []);
      if (!l.includes(ou) && !l.includes(ou.replace(/^brouillon:/, ''))) l.push(ou);
    }
  };
  const brouillons = [], noms = new Map();
  for (const l of lignes) {
    const [, genre, id] = /^site:(page|brouillon):[a-z]{2}:(.+)$/.exec(l.key) || [];
    if (genre === 'brouillon') { brouillons.push([valeurLue(l), `brouillon:${id}`]); continue; }
    if (genre === 'page') { enregistrees.add(id); const c = lireContenu(valeurLue(l)); noms.set(id, [c.nom, c.titre].find(n => typeof n === 'string' && n) || id); }
    noter(valeurLue(l), id || endroitDe(l.key));
  }
  for (const id of [...pages.map(p => p.id), 'commun']) if (defauts[id] && !enregistrees.has(id)) noter(JSON.stringify(defauts[id]), id);
  for (const x of code) noter(x, 'modele');
  /* la page Links remplace ces visuels par la photo de la même soirée (liens-auto.mjs) */
  for (const cle of Object.keys(usages)) if (cle.startsWith(SOIREES)) noter(cle.replace(SOIREES, 'images/liens/soirees/'), 'liens');
  for (const b of brouillons) noter(...b); /* en dernier : une page déjà en ligne avec ce média ne se répète pas */
  /* page enregistrée mais absente de la liste : dite par son nom, jamais confondue avec un réglage */
  const connues = new Map(index.map(p => [p.id, p.titre || p.id]));
  const titres = Object.fromEntries([...enregistrees, ...(connues.has('liens') && Object.values(usages).some(l => l.includes('liens')) ? ['liens'] : [])].filter(id => id !== 'commun').map(id => [id, connues.get(id) || noms.get(id) || id]));
  return { usages, titres: { ...titres, ...Object.fromEntries(pages.map(p => [p.id, p.titre || p.id])) } };
}
