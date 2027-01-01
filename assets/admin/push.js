// Notifications push : ce téléphone s'abonne, choisit ses événements, s'envoie un essai ou s'arrête (Réglages › Règles › Notifications).
// Chaque choix est enregistré tout de suite, à part de la barre « Enregistrer » : il ne vaut que pour ce téléphone.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { section } from './ventes-pieces.js';
import { ligne, bascule } from './lignes-ecran.js';
import { enregistrementSW } from './installer.js';

etendre({
  pu_titre: ['Notifications sur ce téléphone', 'Notifications on this phone'],
  pu_aide: ['Une alerte arrive sur votre écran, même quand l’Admin est fermé. Vous choisissez pour quoi.', 'An alert reaches your screen, even when the Admin is closed. You choose what for.'],
  pu_activer: ['Activer sur ce téléphone', 'Turn on for this phone'], pu_activee: ['Notifications activées', 'Notifications on'],
  pu_couper: ['Tout couper', 'Turn all off'], pu_coupee: ['Notifications coupées sur ce téléphone', 'Notifications off on this phone'],
  pu_essai: ['Envoyer un essai', 'Send a test'], pu_essai_ok: ['Essai envoyé. Il arrive dans quelques secondes.', 'Test sent. It arrives in a few seconds.'],
  pu_essai_non: ['L’essai n’est pas parti. Coupez puis réactivez les notifications.', 'The test was not sent. Turn notifications off, then on again.'],
  pu_tout_de_suite: ['Chaque choix est gardé tout de suite, pour ce téléphone seulement.', 'Each choice is saved right away, for this phone only.'],
  pu_refusee: ['Votre téléphone bloque les notifications de l’Admin. Ouvrez les réglages du navigateur ou de l’appli, autorisez les notifications, puis revenez ici.', 'Your phone blocks notifications from the Admin. Open the browser or app settings, allow notifications, then come back.'],
  pu_ios: ['Sur iPhone : touchez Partager, puis « Sur l’écran d’accueil ». Ouvrez l’Admin depuis cette icône et revenez ici.', 'On iPhone: tap Share, then “Add to Home Screen”. Open the Admin from that icon and come back here.'],
  pu_impossible: ['Ce navigateur ne reçoit pas de notifications. Essayez avec Chrome ou Samsung Internet.', 'This browser cannot receive notifications. Try Chrome or Samsung Internet.'],
  pu_rate: ['Le téléphone n’a pas pu s’abonner. Vérifiez le réseau, puis réessayez.', 'The phone could not subscribe. Check the network, then try again.'],
  pu_vente: ['Vente', 'Sale'], pu_vente_s: ['Billet, pass ou séjour payé', 'Ticket, pass or trip paid'],
  pu_remboursement: ['Remboursement', 'Refund'], pu_remboursement_s: ['Total ou partiel', 'Full or partial'],
  pu_presque: ['Release bientôt épuisée', 'Release almost sold out'], pu_presque_s: ['Une fois par release', 'Once per release'],
  pu_epuise: ['Release épuisée', 'Release sold out'], pu_epuise_s: ['Avec la release qui prend la suite', 'With the release that follows'],
  pu_groupe: ['Groupe', 'Group'], pu_groupe_s: ['Créé, puis bilan à la fin du délai', 'Created, then the result at the deadline'],
  pu_carte: ['Carte refusée', 'Card declined'], pu_carte_s: ['Paiement en plusieurs fois', 'Payment in instalments'],
  pu_inscrit: ['Inscrit', 'Sign-up'], pu_inscrit_s: ['Get notified, liste d’attente, Sign up, séjour', 'Get notified, waiting list, Sign up, trip'],
  pu_message: ['Message', 'Message'], pu_message_s: ['Écrit depuis la page Contact', 'Written from the Contact page'],
  pu_ambassadeur: ['Candidature ambassadeur', 'Ambassador application'], pu_ambassadeur_s: ['À accepter ou refuser', 'To accept or decline'],
  pu_avis: ['Avis', 'Review'], pu_avis_s: ['Laissé après une soirée', 'Left after a party'],
  pu_probleme: ['Problème du site', 'Site problem'], pu_probleme_s: ['Page, paiement ou billet en panne', 'Page, payment or ticket broken'],
  pu_seuil: ['Prévenir quand il reste', 'Alert when this much is left'], pu_seuil_s: ['Pour tous les téléphones', 'For every phone'], pu_seuil_v: ['{n} % des places', '{n}% of spots'],
  pu_autres: ['Autres téléphones prévenus', 'Other phones notified'], pu_oter: ['Retirer {n} ? Ce téléphone ne recevra plus rien.', 'Remove {n}? This phone stops receiving alerts.'], pu_retirer: ['Retirer', 'Remove'],
  pu_g_ventes: ['Ventes et places', 'Sales and spots'], pu_g_gens: ['Les gens', 'People'], pu_g_site: ['Le site', 'The site'],
});

const URL_PUSH = '/.netlify/functions/admin-push', LOCAL = 'mk-admin-push', JOUR = 864e5;
const GROUPES = { ventes: ['vente', 'remboursement', 'presque', 'epuise', 'groupe', 'carte'], gens: ['inscrit', 'message', 'ambassadeur', 'avis'], site: ['probleme'] };
const surIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const possible = () => { try { return !!navigator.serviceWorker && 'PushManager' in window && 'Notification' in window; } catch { return false; } };
const garder = v => { try { if (v) localStorage.setItem(LOCAL, JSON.stringify(v)); else localStorage.removeItem(LOCAL); } catch { /* stockage bloqué */ } };
const garde = () => { try { return JSON.parse(localStorage.getItem(LOCAL) || 'null'); } catch { return null; } };

async function demander(jeton, corps) {
  const r = await fetch(URL_PUSH, { method: corps ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + jeton(), ...(corps ? { 'Content-Type': 'application/json' } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) window.dispatchEvent(new Event('ad:session-expiree'));
  if (!r.ok) throw Object.assign(new Error(d.erreur || 'erreur'), { statut: r.status, corps: d });
  return d;
}
/** Instant de la connexion, gardé quand la session se prolonge : change seulement quand on se reconnecte. */
const connexion = jeton => { try { const p = JSON.parse(atob(jeton().split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))); return p.conn || p.iat || 0; } catch { return 0; } };
const octets = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), c => c.charCodeAt(0));
const memeCle = (abo, cle) => { const k = abo.options?.applicationServerKey; if (!k) return true; const a = new Uint8Array(k), b = octets(cle); return a.length === b.length && a.every((x, i) => x === b[i]); };
/** Même numéro court que le serveur : 24 premiers signes de l'empreinte de l'adresse. */
const numero = async url => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url)))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 24);
function nomAppareil() {
  const u = navigator.userAgent;
  const quoi = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Appareil';
  const ou = /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Edg/.test(u) ? 'Edge' : /Firefox/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : '';
  return [quoi, ou].filter(Boolean).join(', ');
}
const abonnement = async () => { const sw = await enregistrementSW(); return sw ? sw.pushManager.getSubscription() : null; };
async function abonner(cle) {
  const sw = await enregistrementSW();
  if (!sw) throw new Error('sw');
  let abo = await sw.pushManager.getSubscription();
  if (abo && !memeCle(abo, cle)) { await abo.unsubscribe(); abo = null; }
  return abo || sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) });
}
const inscrire = (jeton, abo, plus = { action: 'activer' }) => demander(jeton, { ...plus, abonnement: abo.toJSON(), langue: document.documentElement.lang === 'en' ? 'en' : 'fr', appareil: nomAppareil() });

/** Ouverture de l'Admin : un téléphone activé reste abonné (abonnement changé par le navigateur, mot de passe changé). Une fois par jour et à chaque nouvelle connexion ; muet. */
export async function entretenir(jeton) {
  const g = garde();
  if (!g || !possible() || Notification.permission !== 'granted' || (Date.now() - g.le < JOUR && g.session === connexion(jeton))) return;
  try {
    const { cle } = await demander(jeton), abo = await abonner(cle);
    try { const r = await inscrire(jeton, abo, { action: 'renouveler', id: g.id }); garder({ id: r.telephone.id, le: Date.now(), session: connexion(jeton) }); } catch (e) {
      if (e.statut !== 404) throw e;
      garder(null); await abo.unsubscribe(); /* retiré depuis un autre appareil : il ne revient pas seul */
    }
  } catch (e) { console.warn('notifications non vérifiées', e); }
}
/** Déconnexion choisie : ce téléphone ne montre plus rien. Jamais appelé quand la session expire seule. */
export async function oublierTelephone(jetonActuel) {
  if (!garde()) return;
  garder(null);
  try {
    const abo = await abonnement(); if (!abo) return;
    await Promise.allSettled([demander(() => jetonActuel, { action: 'retirer', id: await numero(abo.endpoint) }), abo.unsubscribe()]);
  } catch (e) { console.warn('notifications non coupées', e); }
}

/** Section de Réglages › Règles ; se remplit seule. */
export function sectionPush({ jeton, annoncer, signaler }) {
  const zone = el('div', { 'data-pu': true, 'aria-live': 'polite' }, squelette(t('chargement'), 'court'));
  const dire = (texte, attr) => el('p', { class: 'vz-s', [attr]: true, texte });
  const bouton = (cle, texte, faire, mal) => { const b = el('button', { type: 'button', class: 'vz-bt ' + (mal || ''), ['data-pu-' + cle]: true, texte, onclick: async () => { b.disabled = true; b.setAttribute('aria-busy', 'true'); try { await faire(); } finally { b.disabled = false; b.removeAttribute('aria-busy'); } } }); return b; };

  async function charger() {
    if (!possible()) return void remplir(zone, dire(t('pu_aide'), 'data-pu-aide'), dire(t(surIOS() ? 'pu_ios' : 'pu_impossible'), 'data-pu-non'));
    let d, moi = null;
    try {
      const abo = Notification.permission === 'granted' ? await abonnement().catch(() => null) : null;
      d = await demander(jeton);
      if (abo) { const id = await numero(abo.endpoint); moi = d.telephones.find(x => x.id === id) || null; }
    } catch (e) { remplir(zone, el('p', { class: 'mka-err', role: 'alert', texte: t('ecran_err') }), bouton('encore', t('recharger'), charger)); if (e.statut !== 401) console.error('notifications non lues', e); return; }
    const autres = d.telephones.filter(x => x.id !== moi?.id);
    const suite = autres.length ? el('div', { class: 'pu-autres' }, el('h3', { class: 'pu-h', texte: t('pu_autres') }), ...autres.map(x => ligne({ nom: x.appareil || '?', sous: x.compte, tag: t('pu_retirer'), attrs: { 'data-pu-oter': x.id }, faire: () => oter(x) }))) : null;
    remplir(zone, dire(t('pu_aide'), 'data-pu-aide'), ...(moi ? active(d, moi) : eteinte(d)), suite);
  }
  async function oter(x) {
    if (!window.confirm(t('pu_oter', { n: x.appareil || x.compte }))) return;
    try { await demander(jeton, { action: 'retirer', id: x.id }); await charger(); } catch (e) { signaler(e); }
  }
  function eteinte(d) {
    if (Notification.permission === 'denied') return [dire(t('pu_refusee'), 'data-pu-refusee')];
    const err = el('p', { class: 'mka-err', role: 'alert' });
    return [bouton('activer', t('pu_activer'), async () => {
      err.textContent = '';
      /* la permission d'abord : elle doit suivre le toucher, sans attente avant */
      if (await Notification.requestPermission() !== 'granted') { if (Notification.permission === 'denied') await charger(); return; }
      let abo; try { abo = await abonner(d.cle); } catch (e) { console.warn('abonnement refusé', e); err.textContent = t('pu_rate'); return; }
      try { const r = await inscrire(jeton, abo); garder({ id: r.telephone.id, le: Date.now(), session: connexion(jeton) }); } catch (e) { signaler(e); return; }
      annoncer(t('pu_activee'), { ton: 'ok' }); await charger(); zone.querySelector('[data-pu-essai]')?.focus({ preventScroll: true });
    }, 'vz-bt--plein'), err];
  }
  function active(d, moi) {
    let choix = [...moi.choix], file = Promise.resolve();
    const seuil = el('select', { id: 'pu-seuil', 'data-pu-seuil': true, onchange: async () => { const avant = d.seuil, n = Number(seuil.value); try { await demander(jeton, { action: 'seuil', seuil: n }); d.seuil = n; } catch (e) { seuil.value = String(avant); signaler(e); } } },
      ...d.seuils.map(n => el('option', { value: String(n), selected: n === d.seuil ? true : null, texte: t('pu_seuil_v', { n }) })));
    const blocSeuil = el('div', { class: 'vz-rang pu-seuil' }, el('label', { for: 'pu-seuil', class: 'vz-r-n', texte: t('pu_seuil') }), seuil, el('small', { class: 'le-sous', texte: t('pu_seuil_s') }));
    blocSeuil.hidden = !choix.includes('presque');
    const ranger = (e, oui, b) => {
      const avec = (l, o) => (o ? [...new Set([...l, e])] : l.filter(x => x !== e));
      choix = avec(choix, oui); if (e === 'presque') blocSeuil.hidden = !oui;
      /* un envoi après l'autre : deux choix rapides ne s'écrasent pas */
      file = file.then(async () => {
        try { await demander(jeton, { action: 'choix', id: moi.id, choix }); }
        catch (err) { choix = avec(choix, !oui); b.poser(!oui); if (e === 'presque') blocSeuil.hidden = oui; signaler(err); }
      });
    };
    const rang = e => { const b = bascule({ nom: t('pu_' + e), sous: t(`pu_${e}_s`), actif: choix.includes(e), attrs: { 'data-pu-choix': e }, surChange: oui => ranger(e, oui, b) }); return b.element; };
    return [
      ...Object.entries(GROUPES).flatMap(([g, l]) => [el('h3', { class: 'pu-h', texte: t('pu_g_' + g) }), ...l.filter(e => d.evenements.includes(e)).flatMap(e => (e === 'presque' ? [rang(e), blocSeuil] : [rang(e)]))]),
      dire(t('pu_tout_de_suite'), 'data-pu-note'),
      el('div', { class: 'pu-duo' },
        bouton('essai', t('pu_essai'), async () => { try { await demander(jeton, { action: 'essai', id: moi.id }); annoncer(t('pu_essai_ok'), { ton: 'ok' }); } catch (e) { if (e.statut === 502 || e.statut === 404) { annoncer(t('pu_essai_non'), { ton: 'erreur' }); await charger(); } else signaler(e); } }),
        bouton('couper', t('pu_couper'), async () => {
          try { await demander(jeton, { action: 'retirer', id: moi.id }); } catch (e) { signaler(e); return; }
          garder(null); await abonnement().then(a => a?.unsubscribe()).catch(() => { /* le serveur n'envoie déjà plus rien */ });
          annoncer(t('pu_coupee'), { ton: 'ok' }); await charger();
        })),
    ];
  }
  charger();
  return section('rg-push', t('pu_titre'), { attrs: { 'data-rg': 'push' } }, zone);
}
