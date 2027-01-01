// Panneau de la cloche : notifications reçues (lues ou non) et corbeille. Une notification effacée va à la corbeille ;
// de là, elle revient ou part pour de bon. Chaque propriétaire a les siennes.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { icone } from './nav.js';
import { onglets, retirer } from './mouvement.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';

etendre({
  no_recues: ['Reçues', 'Inbox'], no_corbeille: ['Corbeille', 'Trash'], no_corbeille_n: ['Corbeille, {n}', 'Trash, {n}'],
  no_tout_lu: ['Tout marquer comme lu', 'Mark all as read'], no_vider: ['Vider la corbeille', 'Empty trash'],
  no_vider_sur: ['Effacer pour toujours les {n} notifications de la corbeille ? Vous ne pourrez pas les retrouver.', 'Delete all {n} notifications in the trash for good? You cannot get them back.'],
  no_lire: ['Marquer comme lue', 'Mark as read'], no_nonlu: ['Marquer comme non lue', 'Mark as unread'], no_effacer: ['Mettre à la corbeille', 'Move to trash'],
  no_remettre: ['Remettre', 'Restore'], no_supprimer: ['Effacer pour toujours', 'Delete for good'], no_x: ['{a} : {x}', '{a}: {x}'],
  no_non_lue: ['Non lue', 'Unread'], no_regler: ['Choisir ce qui sonne sur ce téléphone', 'Choose what rings on this phone'],
  no_vide: ['Aucune notification pour l’instant. Les ventes, les inscrits et les messages arriveront ici.', 'No notifications yet. Sales, sign-ups and messages will show up here.'],
  no_vide_corbeille: ['La corbeille est vide.', 'The trash is empty.'], no_garde: ['Gardées 30 jours, puis effacées toutes seules.', 'Kept for 30 days, then deleted on their own.'],
  no_auj: ['Aujourd’hui', 'Today'], no_hier: ['Hier', 'Yesterday'],
});

const FONCTION = 'admin-notifications';
const ICONE = { vente: 'billets', remboursement: 'retour', presque: 'alerte', epuise: 'billets', groupe: 'ambassadeurs', carte: 'carte', inscrit: 'comptes', message: 'message', ambassadeur: 'ambassadeurs', avis: 'avis', probleme: 'alerte' };
const MAL = ['remboursement', 'carte', 'probleme'], ATTENTION = ['presque', 'epuise'];
const langue = () => (document.documentElement.lang === 'en' ? 'en' : 'fr');
const local = () => (langue() === 'en' ? 'en-US' : 'fr-FR');
const jourDe = d => new Date(d).toDateString();
function nomJour(le) {
  const hier = new Date(); hier.setDate(hier.getDate() - 1);
  return jourDe(le) === jourDe(Date.now()) ? t('no_auj') : jourDe(le) === jourDe(hier) ? t('no_hier') : new Date(le).toLocaleDateString(local(), { weekday: 'long', day: 'numeric', month: 'long' });
}

export function ouvrirNotifications({ appeler, signaler, poserNonLus }) {
  let liste = null, vue = 'recues', file = Promise.resolve(), attente = 0, rate = false, tour = 0, ouvert = true;
  const arrivee = () => { if (liste && !attente) lire(); }; /* une notification arrive, panneau ouvert */
  window.addEventListener('ad:notif', arrivee); window.addEventListener('ad:cloche-fin', () => { if (ouvert) fermerPanneau(); }, { once: true });
  const barre = onglets({ liste: [{ cle: 'recues', nom: t('no_recues') }, { cle: 'corbeille', nom: t('no_corbeille') }], actif: vue, titre: t('cl_nom'), panneau: 'no-zone', attr: 'data-no-onglet', surChoix: c => { vue = c; peindre(); } });
  const zone = el('div', { id: 'no-zone', class: 'no-zone', role: 'tabpanel', tabindex: '-1', 'data-no-zone': true }, squelette(t('chargement'), 'liste'));
  const regler = el('a', { class: 'vz-lien no-regler', href: '#/reglages/push', 'data-no-regler': true, texte: t('no_regler'), onclick: () => { if (location.hash === '#/reglages/push') fermerPanneau(); } });
  ouvrirPanneau({ titre: t('cl_nom'), cle: 'notifications', surFermeture: () => { ouvert = false; window.removeEventListener('ad:notif', arrivee); } }, el('div', { class: 'no' }, barre, regler, zone));

  const ici = () => liste.filter(x => x.corbeille === (vue === 'corbeille'));
  function compter() {
    poserNonLus(liste.filter(x => !x.lu && !x.corbeille).length);
    const n = liste.filter(x => x.corbeille).length; barre.renommer('corbeille', n ? t('no_corbeille_n', { n }) : t('no_corbeille'));
  }
  /** Montré tout de suite, envoyé derrière, l'un après l'autre ; en cas d'échec le serveur a raison. */
  function envoyer(action, ids) {
    for (const x of liste) if (ids.includes(x.id)) Object.assign(x, { lire: { lu: true }, nonlu: { lu: false }, effacer: { corbeille: true }, remettre: { corbeille: false }, supprimer: {} }[action]);
    if (action === 'supprimer') liste = liste.filter(x => !ids.includes(x.id));
    compter(); attente++; tour++;
    file = file.then(async () => {
      try { await appeler(FONCTION, { methode: 'POST', corps: { action, ids, langue: langue() } }); } catch (e) { rate = true; signaler(e); }
      attente--;
      if (ouvert && rate && !attente) { rate = false; await lire(); }
    });
  }
  const petit = (nom, x, trace, faire, attr, mal) => { const dit = t('no_x', { a: t(nom), x: x.titre }); return el('button', { type: 'button', class: 'no-bt' + (mal ? ' no-bt--mal' : ''), [attr]: x.id, 'aria-label': dit, title: t(nom), onclick: faire }, icone(trace)); };

  async function partir(x, action, vers) {
    const li = zone.querySelector(`[data-no="${x.id}"]`), voisins = [...zone.querySelectorAll('[data-no]')], i = voisins.indexOf(li), suite = (voisins[i + 1] || voisins[i - 1])?.dataset.no;
    envoyer(action, [x.id]);
    li.inert = true; await retirer(li, vers);
    if (!ouvert) return;
    peindre(); (suite && zone.querySelector(`[data-no="${suite}"] .no-corps`) || zone).focus({ preventScroll: true });
  }
  function carte(x) {
    const poubelle = vue === 'corbeille';
    const heure = new Date(x.le).toLocaleTimeString(local(), { hour: '2-digit', minute: '2-digit' });
    const dedans = [el('span', { class: 'no-t' }, x.lu || poubelle ? null : el('span', { class: 'no-cache', texte: t('no_non_lue') + '. ' }), x.titre), x.texte ? el('span', { class: 'no-s', texte: x.texte }) : null, el('time', { class: 'no-h', datetime: x.le, texte: heure })];
    const ton = MAL.includes(x.type) ? 'mal' : ATTENTION.includes(x.type) ? 'att' : 'ok';
    return el('li', { class: 'no-l', 'data-no': x.id, 'data-no-lu': String(x.lu || poubelle) },
      el('span', { class: 'no-i no-i--' + ton, 'aria-hidden': 'true' }, icone(ICONE[x.type] || 'cloche')),
      poubelle ? el('div', { class: 'no-corps', tabindex: '-1' }, ...dedans) : el('button', { type: 'button', class: 'no-corps', 'data-no-ouvrir': x.id, onclick: () => aller(x) }, ...dedans),
      el('div', { class: 'no-bts' }, ...(poubelle
        ? [petit('no_remettre', x, 'retour', () => partir(x, 'remettre', -1), 'data-no-remettre'), petit('no_supprimer', x, 'corbeille', () => partir(x, 'supprimer', 1), 'data-no-supprimer', true)]
        : [petit(x.lu ? 'no_nonlu' : 'no_lire', x, x.lu ? 'nonlu' : 'coche', () => { envoyer(x.lu ? 'nonlu' : 'lire', [x.id]); peindre(); zone.querySelector(`[data-no-marquer="${x.id}"]`)?.focus({ preventScroll: true }); }, 'data-no-marquer'), petit('no_effacer', x, 'corbeille', () => partir(x, 'effacer', 1), 'data-no-effacer')])));
  }
  function aller(x) {
    if (!x.lu) envoyer('lire', [x.id]);
    const hash = (String(x.url).match(/^\/admin\/(#\/[\w/-]*)$/) || [])[1] || '#/';
    if (location.hash === hash) fermerPanneau(); else location.hash = hash; /* le changement d'écran ferme le panneau */
  }
  function peindre() {
    const l = ici(), jours = new Map();
    for (const x of l) { const j = nomJour(x.le); jours.set(j, [...(jours.get(j) || []), x]); }
    const nonLues = l.filter(x => !x.lu).map(x => x.id);
    const tout = vue === 'recues'
      ? nonLues.length ? el('button', { type: 'button', class: 'vz-bt', 'data-no-tout-lu': true, texte: t('no_tout_lu'), onclick: () => { envoyer('lire', nonLues); peindre(); zone.focus({ preventScroll: true }); } }) : null
      : l.length ? el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-no-vider': true, texte: t('no_vider'), onclick: () => { if (!window.confirm(t('no_vider_sur', { n: l.length }))) return; envoyer('supprimer', l.map(x => x.id)); peindre(); zone.focus({ preventScroll: true }); } }) : null;
    remplir(zone, tout,
      l.length ? null : el('p', { class: 'vz-vide', 'data-no-vide': true, texte: t(vue === 'recues' ? 'no_vide' : 'no_vide_corbeille') }),
      ...[...jours].map(([j, xs]) => el('section', {}, el('h3', { class: 'no-j', texte: j }), el('ul', { class: 'no-liste' }, ...xs.map(carte)))),
      l.length ? el('p', { class: 'vz-s', texte: t('no_garde') }) : null);
  }
  async function lire() {
    const debut = tour;
    try { const r = await appeler(`${FONCTION}?langue=${langue()}`); if (!ouvert || debut !== tour) return; /* un choix fait pendant la lecture l'emporte */ liste = r.liste || []; compter(); peindre(); } catch (e) {
      if (!ouvert || e.statut === 401) return;
      console.error('notifications non lues', e);
      remplir(zone, el('p', { class: 'mka-err', role: 'alert', texte: t('ecran_err') }), el('button', { type: 'button', class: 'vz-bt', 'data-no-encore': true, texte: t('recharger'), onclick: lire }));
    }
  }
  return lire();
}
