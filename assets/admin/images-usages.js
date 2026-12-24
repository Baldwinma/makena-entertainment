// Médias : où chaque photo ou vidéo sert sur le site. Tant que la réponse n'est pas là, rien n'est dit inutilisé.
import { t, etendre } from './i18n.js';
import { API, jeton } from './images.js';

etendre({ mu_brouillon: ['{n} (brouillon)', '{n} (draft)'], mu_commun: ['Parties communes', 'Shared parts'], mu_modele: ['Modèle du site', 'Site template'], mu_reglages: ['Réglages', 'Settings'] });
let recu = null; /* { usages, titres } */

export async function chargerUsages() {
  recu = null;
  try {
    const r = await fetch(API + '?action=usages', { headers: { Authorization: `Bearer ${jeton()}` } });
    const d = r.ok ? await r.json() : null;
    recu = d?.usages ? d : null;
  } catch { recu = null; }
}
/** Pages où sert ce média : [] = nulle part, null = pas su. Un fichier envoyé se retrouve par son nom, une photo du site par son chemin. */
export const usageDe = m => (recu && !m.envoi ? recu.usages[m.url.startsWith('images/') ? m.url : m.nom] || [] : null);
/** Nom lisible d'une page rendue par le serveur. */
export function nomPage(id) {
  if (id.startsWith('brouillon:')) return t('mu_brouillon', { n: nomPage(id.slice(10)) });
  if (!recu) return id;
  return recu.titres?.[id] || t({ commun: 'mu_commun', modele: 'mu_modele' }[id] || 'mu_reglages');
}
