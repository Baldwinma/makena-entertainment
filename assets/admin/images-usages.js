// Médias : où chaque photo ou vidéo sert sur le site. Tant que la réponse n'est pas là, rien n'est dit inutilisé.
import { t, etendre, langue } from './i18n.js';
import { API, jeton } from './images.js';

etendre({ mu_brouillon: ['{n} (brouillon)', '{n} (draft)'], mu_commun: ['Parties communes', 'Shared parts'], mu_modele: ['Modèle du site', 'Site template'], mu_r_emails: ['Réglages › E-mails', 'Settings › Emails'], mu_r_textes: ['Réglages › Textes', 'Settings › Texts'], mu_r_sejours: ['Réglages › Séjours', 'Settings › Trips'], mu_r_billets: ['Billets', 'Tickets'], mu_r_index: ['Liste des pages', 'Page list'],
  mu_autre: ['Donnée enregistrée « {n} »', 'Saved data “{n}”'], mu_e_archive: ['page archivée', 'archived page'], mu_e_brouillon: ['brouillon, pas en ligne', 'draft, not live'], mu_e_absente: ['ancienne page, plus sur le site', 'old page, no longer on the site'] });
const REGLAGES = ['emails', 'textes', 'sejours', 'billets', 'index'];
let recu = null; /* { usages, titres, lieux } */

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
/** Endroits précis où sert ce média : [{ nom, detail, href }] ; [] si le détail n'est pas connu. */
export const lieuxDe = m => ((recu && !m.envoi && recu.lieux?.[m.url.startsWith('images/') ? m.url : m.nom]) || []).map(l => ({
  nom: nomPage(l.ou), href: l.page ? `#/page/${encodeURIComponent(l.page)}${l.section > 1 ? '/' + l.section : ''}` : '',
  detail: [[l.element, l.champ?.[langue === 'en' ? 'en' : 'fr']].filter(Boolean).join(' › '), l.etat ? t('mu_e_' + l.etat) : ''].filter(Boolean).join(', '),
}));
/** Nom lisible d'une page rendue par le serveur. */
export function nomPage(id) {
  if (id.startsWith('brouillon:')) return t('mu_brouillon', { n: nomPage(id.slice(10)) });
  if (!recu) return id;
  return recu.titres?.[id] || t({ commun: 'mu_commun', modele: 'mu_modele' }[id] || (REGLAGES.includes(id) ? 'mu_r_' + id : 'mu_autre'), { n: id });
}
