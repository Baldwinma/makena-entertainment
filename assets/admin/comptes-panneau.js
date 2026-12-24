// Comptes : panneau d'une personne (ou d'un nouveau compte). Choisir un rôle allume aussitôt les écrans qu'il ouvre.
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { echanger } from './mouvement.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { ligne, bascule, trace, TRACES } from './lignes-ecran.js';
import { barreAcces, nomsAcces, ROLES } from './comptes-acces.js';

etendre({
  cp_voit: ['Ce que la personne voit', 'What the person sees'], cp_rien: ['Rien : le compte est coupé.', 'Nothing: the account is off.'],
  cp_sous: ['La personne se connecte à l’admin avec cet identifiant', 'The person logs in to the admin with this username'],
  cp_actif: ['Compte actif', 'Active account'], cp_actif_s: ['Coupé : la personne ne peut plus se connecter', 'When off, the person cannot log in'],
  cp_mdp_s: ['Ses sessions ouvertes seront fermées', 'Its open sessions will be closed'], cp_mdp: ['Nouveau mot de passe', 'New password'],
  cp_enregistrer: ['Enregistrer', 'Save'], cp_2fa: ['Remettre à zéro la double vérification', 'Reset two-step verification'], cp_supprimer: ['Supprimer le compte', 'Delete the account'],
  cp_ok: ['Compte « {n} » enregistré. Ses sessions ouvertes sont fermées.', 'Account “{n}” saved. Its open sessions are closed.'],
  cp_perdu: ['Le changement de « {n} » n’est pas enregistré.', 'The change to “{n}” is not saved.'], cp_reprendre: ['Reprendre', 'Resume'],
});
const NOM = /^[a-z0-9][a-z0-9._-]{2,39}$/i, MDP_MIN = 12;

/** Choix du rôle : boutons radio, flèches du clavier. */
function choixRole(role, surChoix) {
  const bts = ROLES.map(r => el('button', { type: 'button', role: 'radio', class: 'vz-rang le-ligne co-role', 'data-co-role': r, onclick: () => choisir(r) },
    el('b', { class: 'vz-r-n', texte: t('role_' + r) }), el('span', { class: 'le-bout' }, el('span', { class: 'co-rond' }, trace(TRACES.coche))), el('small', { class: 'le-sous', texte: t('role_' + r + '_aide') })));
  const peindre = () => bts.forEach((b, i) => { const oui = ROLES[i] === role; b.setAttribute('aria-checked', String(oui)); b.tabIndex = oui ? 0 : -1; });
  const choisir = r => { role = r; peindre(); surChoix(r); };
  peindre();
  return el('div', { role: 'radiogroup', 'aria-label': t('co_col_role'), class: 'co-roles', onkeydown: e => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const i = (ROLES.indexOf(role) + d + ROLES.length) % ROLES.length; choisir(ROLES[i]); bts[i].focus();
  } }, ...bts);
}

/**
 * compte : null = nouveau. envoyer(corps, message) → erreur à montrer ('' si c'est fait). reinit(nom) : double vérification.
 * saisie : reprise d'un panneau fermé sans enregistrer.
 */
export function panneauCompte({ compte, moi, envoyer, reinit, annoncer, saisie }) {
  const neuf = !compte, s = saisie || { nom: '', role: neuf ? 'accueil' : compte.role, actif: neuf || compte.actif, mdp: '' };
  const vous = !neuf && compte.nom === moi, nom = () => (neuf ? s.nom.trim() : compte.nom);
  const err = el('p', { class: 'mka-err', id: 'co-err', role: 'alert', 'data-co-err': true });
  const acces = barreAcces(s.role, s.actif), noms = el('p', { class: 'vz-s', 'data-co-noms': true });
  const dire = () => (s.actif ? nomsAcces(s.role).join(', ') : t('cp_rien'));
  noms.textContent = dire();
  const montrer = () => { acces.poser(s.role, s.actif); echanger(noms, 0, dire()); err.textContent = ''; };
  const voit = el('div', { class: 'co-voit' }, el('h3', { texte: t('cp_voit') }), acces.element, noms);
  if (vous) return ouvrirPanneau({ titre: compte.nom, sous: t('co_vous_aide'), cle: 'compte' }, voit);

  const champNom = neuf ? el('div', { class: 'mka-champ' }, el('label', { for: 'co-nom', texte: t('co_nom') }),
    el('input', { id: 'co-nom', name: 'nom', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 40, placeholder: 'ama.k', value: s.nom, 'aria-describedby': 'co-nom-aide co-err', oninput: e => { s.nom = e.target.value; err.textContent = ''; } }),
    el('p', { class: 'mka-aide', id: 'co-nom-aide', texte: t('co_nom_aide') })) : null;
  const mdp = el('input', { id: 'co-mdp', name: 'mdp', type: 'password', autocomplete: 'new-password', value: s.mdp, 'aria-describedby': 'co-mdp-aide co-err', oninput: e => { s.mdp = e.target.value; err.textContent = ''; } });
  const champMdp = el('div', { class: 'mka-champ', 'data-co-mdp': true }, el('label', { for: 'co-mdp', texte: neuf ? t('mot_de_passe') : t('cp_mdp') }), mdp, el('p', { class: 'mka-aide', id: 'co-mdp-aide', texte: t('co_mdp_aide') }));
  let fini = false, mdpVisible = neuf || !!s.mdp;
  const zoneMdp = el('div', {}, mdpVisible ? champMdp : null);
  const actif = neuf ? null : bascule({ nom: t('cp_actif'), sous: t('cp_actif_s'), actif: s.actif, attrs: { 'data-co-actif': true }, surChange: oui => { s.actif = oui; montrer(); } });
  const changerMdp = neuf || mdpVisible ? null : ligne({ nom: t('co_changer_mdp'), sous: t('cp_mdp_s'), attrs: { 'data-co-mdp-ouvrir': true }, faire: () => { mdpVisible = true; changerMdp.remove(); echanger(zoneMdp, 0, champMdp); mdp.focus(); } });
  const change = () => (neuf ? !!(s.nom || s.mdp) : s.role !== compte.role || s.actif !== compte.actif || !!s.mdp);

  const occuper = async (bouton, faire) => { bouton.disabled = true; try { const e = await faire(); if (e) { err.textContent = e; return; } fini = true; fermerPanneau(); } finally { bouton.disabled = false; } };
  const valider = ev => {
    ev.preventDefault();
    if (neuf && !NOM.test(nom())) { err.textContent = t('co_err_nom'); form.querySelector('#co-nom').focus(); return; }
    if (mdpVisible && (neuf || s.mdp) && s.mdp.trim().length < MDP_MIN) { err.textContent = t('co_err_mdp'); mdp.focus(); return; }
    if (!change()) { fini = true; return fermerPanneau(); }
    const n = nom(), plusieurs = !neuf && [s.role !== compte.role, s.actif !== compte.actif, !!s.mdp].filter(Boolean).length > 1;
    const ok = neuf ? 'co_ok_cree' : plusieurs ? 'cp_ok' : s.mdp ? 'co_ok_mdp' : s.role !== compte.role ? 'co_ok_role' : s.actif ? 'co_ok_reactive' : 'co_ok_desactive';
    occuper(ok1, () => envoyer({ action: 'compte', ...(neuf ? { nouveau: true } : { actif: s.actif }), nom: n, role: s.role, ...(s.mdp ? { mdp: s.mdp } : {}) }, t(ok, { n })));
  };
  const ok1 = el('button', { type: 'submit', class: 'vz-bt vz-bt--plein', texte: t(neuf ? 'co_creer' : 'cp_enregistrer') });
  const danger = neuf ? null : el('div', { class: 'vz-actes' },
    el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-2fa-reinit': compte.nom, texte: t('cp_2fa'), onclick: async e => {
      if (!window.confirm(t('co_2fa_confirmer', { n: compte.nom }))) return;
      const b = e.currentTarget; b.disabled = true; try { await reinit(compte.nom); } finally { b.disabled = false; }
    } }),
    el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-supprimer': compte.nom, texte: t('cp_supprimer'), onclick: e => {
      if (window.confirm(t('co_supprimer_confirmer', { n: compte.nom }))) occuper(e.currentTarget, () => envoyer({ action: 'compte-supprimer', nom: compte.nom }, t('co_ok_supprime', { n: compte.nom })));
    } }));
  const form = el('form', { id: neuf ? 'co-ajout' : 'co-modif', class: 'co-form', novalidate: true, onsubmit: valider },
    champNom, voit, choixRole(s.role, r => { s.role = r; montrer(); }), neuf ? null : el('div', { class: 'co-suite' }, actif.element, changerMdp), zoneMdp, danger,
    el('div', { class: 'co-pied' }, err, ok1));
  ouvrirPanneau({ titre: neuf ? t('co_ajouter') : compte.nom, sous: neuf ? t('cp_sous') : compte.par ? t('co_cree', { p: compte.par }) : t('role_' + compte.role), cle: 'compte',
    /* fermé sans enregistrer : on le dit, et un geste rouvre le panneau tel quel */
    surFermeture: () => { if (!fini && change() && location.hash.startsWith('#/comptes')) annoncer(t('cp_perdu', { n: nom() || t('co_ajouter') }), { ton: 'erreur', action: { texte: t('cp_reprendre'), faire: () => { annoncer(''); panneauCompte({ compte, moi, envoyer, reinit, annoncer, saisie: s }); } } }); } }, form);
}
