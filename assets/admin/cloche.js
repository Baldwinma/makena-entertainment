// La cloche : en haut de chaque écran, avec le nombre de notifications non lues. Le panneau (notifications.js) n'est chargé qu'au toucher.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { icone } from './nav.js';

etendre({ cl_nom: ['Notifications', 'Notifications'], cl_nom_n: ['Notifications, {n} non lues', 'Notifications, {n} unread'] });

const FONCTION = 'admin-notifications', RELEVE_MS = 60_000;
let outils = null, nonLus = 0, releveLe = 0, enRoute = null;

function peindre(b) {
  const nom = nonLus ? t('cl_nom_n', { n: nonLus }) : t('cl_nom');
  b.setAttribute('aria-label', nom); b.title = nom;
  b.querySelector('b')?.remove();
  if (nonLus) b.append(el('b', { 'data-cl-n': true, 'aria-hidden': 'true', texte: nonLus > 99 ? '99+' : String(nonLus) }));
}
/** Nombre affiché sur la cloche. */
export function poserNonLus(n) {
  const plus = n > nonLus; nonLus = n; releveLe = Date.now();
  for (const b of document.querySelectorAll('[data-ad-cloche]')) { peindre(b); if (plus) { b.classList.remove('cl-sonne'); void b.offsetWidth; b.classList.add('cl-sonne'); } }
}
async function ouvrir(b) {
  b.setAttribute('aria-busy', 'true');
  try { const m = await outils.charger(); m.ouvrirNotifications({ ...outils, poserNonLus }); } catch (e) { console.error('notifications non chargées', e); outils.annoncer(t('ecran_err'), { ton: 'erreur' }); } finally { b.removeAttribute('aria-busy'); }
}
export function boutonCloche() {
  if (!outils?.permis()) return null;
  const b = el('button', { type: 'button', class: 'vz-rond', 'data-ad-cloche': true, 'aria-haspopup': 'dialog', onclick: () => ouvrir(b) }, icone('cloche'));
  peindre(b);
  return b;
}
/** Relit le nombre de non lues ; muet si le réseau manque. Sans `toutDeSuite` : au plus une fois par minute. */
export function relever(toutDeSuite = false) {
  if (!outils?.permis() || document.hidden || enRoute || (!toutDeSuite && Date.now() - releveLe < RELEVE_MS)) return enRoute;
  const debut = releveLe = Date.now();
  enRoute = outils.appeler(FONCTION + '?n=1').then(r => { if (releveLe === debut && outils.permis()) poserNonLus(r.nonLus || 0); }, () => { /* reprise au prochain passage */ }).finally(() => { enRoute = null; });
  return enRoute;
}
/** Notification touchée sur le téléphone : lue aussi dans la cloche. */
export const marquerLue = id => (/^[0-9a-f]{24}$/.test(id || '') && outils?.permis() ? outils.appeler(FONCTION, { methode: 'POST', corps: { action: 'lire', ids: [id] } }).then(r => poserNonLus(r.nonLus), () => { /* reste non lue */ }) : null);
export const oublierCloche = () => { nonLus = 0; releveLe = 0; window.dispatchEvent(new Event('ad:cloche-fin')); }; /* panneau ouvert : il se ferme */
/** outils : { permis, appeler, annoncer, signaler, charger }. */
export function demarrerCloche(o) {
  outils = o;
  setInterval(() => relever(), RELEVE_MS);
  document.addEventListener('visibilitychange', () => relever());
}
