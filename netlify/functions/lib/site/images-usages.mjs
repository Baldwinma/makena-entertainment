// Où sert chaque média ? Lu dans les pages, brouillons et réglages enregistrés, le contenu du dépôt et le code du site.
import { INDEX, DEFAUTS, IMAGES_CODE } from './defauts.gen.mjs';

export const valeurLue = l => (typeof l.value === 'string' ? l.value : JSON.stringify(l.value ?? ''));
const CITE = /envois\/([\w.-]+\.(?:webp|jpe?g|png|mp4|webm))|(images\/[\w./-]+\.(?:webp|jpe?g|png|mp4|webm))/gi;
const SOIREES = 'images/festival/portimao-2027/';
const lireIndex = (lignes, repli) => {
  const l = lignes.find(x => x.key === 'site:index');
  try { const v = l && JSON.parse(valeurLue(l)); return Array.isArray(v) && v.length ? v : repli; } catch { return repli; }
};

/**
 * lignes : réglages « site:* » → { usages, titres }.
 * usages : nom d'un envoi, ou chemin d'une photo du site → pages (« brouillon:x » : pas encore en ligne, « modele » : code du site).
 */
export function usagesDe(lignes, { index = INDEX, defauts = DEFAUTS, code = IMAGES_CODE } = {}) {
  const pages = lireIndex(lignes, index), usages = {}, enregistrees = new Set();
  const noter = (texte, ou) => {
    for (const [, envoi, site] of texte.replace(/\\\//g, '/').matchAll(CITE)) {
      const cle = envoi || site.replace(/-800\.webp$/i, '.webp'), l = Object.hasOwn(usages, cle) ? usages[cle] : (usages[cle] = []);
      if (!l.includes(ou) && !l.includes(ou.replace(/^brouillon:/, ''))) l.push(ou);
    }
  };
  const brouillons = [];
  for (const l of lignes) {
    const [, genre, id] = /^site:(page|brouillon):[a-z]{2}:(.+)$/.exec(l.key) || [];
    if (genre === 'brouillon') { brouillons.push([valeurLue(l), `brouillon:${id}`]); continue; }
    if (genre === 'page') enregistrees.add(id);
    noter(valeurLue(l), id || String(l.key).replace(/^site:/, ''));
  }
  for (const id of [...pages.map(p => p.id), 'commun']) if (defauts[id] && !enregistrees.has(id)) noter(JSON.stringify(defauts[id]), id);
  for (const x of code) noter(x, 'modele');
  /* la page Links remplace ces visuels par la photo de la même soirée (liens-auto.mjs) */
  for (const cle of Object.keys(usages)) if (cle.startsWith(SOIREES)) noter(cle.replace(SOIREES, 'images/liens/soirees/'), 'liens');
  for (const b of brouillons) noter(...b); /* en dernier : une page déjà en ligne avec ce média ne se répète pas */
  return { usages, titres: Object.fromEntries(pages.map(p => [p.id, p.titre || p.id])) };
}
