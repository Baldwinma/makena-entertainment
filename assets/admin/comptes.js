// Écran « Comptes » (propriétaire) : les personnes qui se connectent à l'admin, rangées par rôle ; sous chaque nom, les écrans qu'elle peut ouvrir.
// Les mots de passe sont hachés côté serveur (site:comptes) et ne reviennent jamais au navigateur.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { tete, reordonner } from './mouvement.js';
import { section } from './ventes-pieces.js';
import { fermerPanneau } from './ventes-panneau.js';
import { ligne, chevron, trace, TRACES } from './lignes-ecran.js';
import { barreAcces, ROLES } from './comptes-acces.js';
import { panneauCompte } from './comptes-panneau.js';

etendre({
  co_dire: ['Chaque barre montre les écrans que la personne peut ouvrir.', 'Each bar shows the screens the person can open.'],
  co_coupe: ['Coupé', 'Off'], co_personne: ['Personne pour l’instant.', 'Nobody yet.'], co_n: ['{n} : {r}', '{n}: {r}'],
  co_connexion: ['Votre connexion', 'Your login'], co_2fa_s: ['Un code du téléphone, en plus du mot de passe', 'A code from your phone, on top of the password'],
  co_env_note: ['Le compte principal se change dans les réglages Netlify, pas ici.', 'The main account is changed in the Netlify settings, not here.'],
});
const ERREURS = { nom: 'co_err_nom', role: 'co_err_role', mdp: 'co_err_mdp', pris: 'co_err_pris', soi: 'co_err_soi', soi_2fa: 'co_err_soi_2fa' };

/** Initiales d'un identifiant : « ama.k » → AK, « lea » → LE. */
const initiales = nom => { const m = nom.split(/[._-]+/).filter(Boolean); return (m.length > 1 ? m[0][0] + m[1][0] : nom.slice(0, 2)).toUpperCase(); };

export async function afficherComptes(main, { api, annoncer, signaler, moi, jeton = () => '' }) {
  const recharger = () => afficherComptes(main, { api, annoncer, signaler, moi, jeton });
  const plus = el('button', { type: 'button', class: 'vz-rond', 'data-co-ajouter': true, 'aria-label': t('co_ajouter'), title: t('co_ajouter'), onclick: () => ouvrir(null) }, trace(TRACES.ajout));
  const zone = el('div', { 'data-co-liste': true }, squelette(t('chargement')));
  main.className = 'mka-main mka-main--comptes';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('div', { class: 'vz co' }, tete(t('co_titre'), plus), el('p', { class: 'co-dire', texte: t('co_dire') }),
    el('div', { class: 'co-deux' }, zone, el('div', {},
      section('co-connexion', t('co_connexion'), {}, ligne({ nom: t('se_2fa'), sous: t('co_2fa_s'), attrs: { 'data-co-securite': true }, faire: () => { location.hash = '#/securite'; } })),
      el('p', { class: 'vz-note', texte: t('co_env_note') })))));
  let d;
  try { d = await api('?action=comptes'); } catch (e) { main.removeAttribute('aria-busy'); return signaler(e, recharger); }
  main.removeAttribute('aria-busy');

  const groupes = Object.fromEntries(ROLES.map(r => [r, el('div', { class: 'co-groupe', 'data-co-groupe': r })]));
  remplir(zone, ...ROLES.map(r => { const s = section('co-' + r, t('role_' + r), { attrs: { 'data-co-role-carte': r } }, groupes[r]); s.querySelector('header').append(el('p', { class: 'vz-s', texte: t('role_' + r + '_aide') })); return s; }));

  /** Envoie une modification ; rend le texte de l'erreur connue, '' quand c'est fait. */
  async function envoyer(corps, ok) {
    try {
      await api('', { ...corps, version: d.version });
      d = await api('?action=comptes'); peindre(); annoncer(ok, { ton: 'ok' });
      return '';
    } catch (e) {
      if (e.statut === 400 && ERREURS[e.corps?.erreur]) return t(ERREURS[e.corps.erreur]);
      if (e.statut === 401 || e.statut === 409) fermerPanneau();
      signaler(e, recharger); return ' ';
    }
  }
  /** Double vérification d'un autre compte (téléphone perdu). */
  async function reinit(n) {
    try {
      const r = await fetch('/.netlify/functions/admin-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jeton() }, body: JSON.stringify({ action: 'reinitialiser', nom: n }) });
      if (!r.ok) throw Object.assign(new Error('2fa ' + r.status), { statut: r.status });
      annoncer(t('co_2fa_ok', { n }), { ton: 'ok' });
    } catch (e) { signaler(e, recharger); }
  }
  const ouvrir = n => { annoncer(''); panneauCompte({ compte: n && d.comptes.find(c => !c.env && c.nom === n), moi, envoyer, reinit, annoncer }); };

  const lignes = new Map(); // clé → { element, poser } : une ligne garde sa place et glisse quand le rôle change
  function creer(c) {
    const acces = barreAcces(c.role, c.env || c.actif), statut = el('span', { class: 'le-tag', 'data-co-statut': true }), rond = el('span', { class: 'co-ini', 'aria-hidden': 'true', 'data-co-init': true, texte: initiales(c.nom) });
    const corps = [el('span', { class: 'co-haut' }, rond, el('span', { class: 'co-qui' }, el('b', { texte: c.nom }), el('small', { texte: c.env ? t('co_env') : c.nom === moi ? t('co_vous') : c.par ? t('co_cree', { p: c.par }) : '' })), statut, c.env ? null : chevron()), acces.element];
    const attrs = { class: 'co-pers', 'data-compte': c.nom, 'data-mv': (c.env ? 'env:' : '') + c.nom };
    const element = c.env ? el('div', attrs, ...corps) : el('button', { type: 'button', ...attrs, onclick: () => ouvrir(c.nom) }, ...corps);
    return { element, poser(x) {
      const oui = x.env || x.actif; acces.poser(x.role, oui); element.dataset.coRole = x.role; element.dataset.coActif = oui ? 'oui' : 'non';
      statut.textContent = oui ? '' : t('co_coupe');
      if (!x.env) element.setAttribute('aria-label', `${t('co_n', { n: x.nom, r: t('role_' + x.role) })}${oui ? '' : ', ' + t('co_coupe')}. ${acces.element.getAttribute('aria-label')}`);
    } };
  }
  function peindre() {
    reordonner(zone, () => {
      const vus = new Set();
      for (const c of d.comptes) {
        const cle = (c.env ? 'env:' : '') + c.nom; vus.add(cle);
        if (!lignes.has(cle)) lignes.set(cle, creer(c));
        const l = lignes.get(cle); (groupes[c.role] || groupes.accueil).append(l.element); l.poser(c);
      }
      for (const [k, l] of lignes) if (!vus.has(k)) { l.element.remove(); lignes.delete(k); }
      for (const g of Object.values(groupes)) { g.querySelector('.vz-vide')?.remove(); if (!g.children.length) g.append(el('p', { class: 'vz-vide', texte: t('co_personne') })); }
    });
  }
  peindre();
}
