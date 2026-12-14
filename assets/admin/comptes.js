// Écran « Comptes » (propriétaire) : liste des personnes qui se connectent à l'admin, leur rôle, ajout, retrait.
// Les mots de passe sont hachés côté serveur (site:comptes) et ne reviennent jamais au navigateur.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { tuiles, blocApercu, nombre } from './apercu.js';

etendre({
  co_t_actifs: ['Comptes actifs', 'Active accounts'], co_t_inactif: ['{n} désactivé', '{n} disabled'], co_t_inactifs: ['{n} désactivés', '{n} disabled'],
  co_t_proprietaire: ['Propriétaires', 'Owners'], co_t_editeur: ['Éditeurs', 'Editors'], co_t_accueil: ['Accueil', 'Door staff'],
});

const ROLES = ['proprietaire', 'editeur', 'accueil'];
/** Vue d'ensemble : comptes actifs (désactivés à part) et nombre de comptes actifs par rôle. */
function apercu(comptes) {
  const actif = c => c.env || c.actif;
  const actifs = comptes.filter(actif), inactifs = comptes.length - actifs.length;
  return blocApercu('comptes', tuiles([
    { cle: 'actifs', libelle: t('co_t_actifs'), valeur: nombre(actifs.length), sous: inactifs ? t(inactifs === 1 ? 'co_t_inactif' : 'co_t_inactifs', { n: nombre(inactifs) }) : null },
    ...ROLES.map(r => ({ cle: r, libelle: t('co_t_' + r), valeur: nombre(actifs.filter(c => c.role === r).length) })),
  ], { class: 'ad-stats ad-stats--apercu ad-stats--pair' }));
}

const ERREURS = { nom: 'co_err_nom', role: 'co_err_role', mdp: 'co_err_mdp', pris: 'co_err_pris', soi: 'co_err_soi' };

export async function afficherComptes(main, { api, annoncer, signaler, moi }) {
  const recharger = () => afficherComptes(main, { api, annoncer, signaler, moi });
  main.className = 'ad-main';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('h1', { texte: t('co_titre') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  let d;
  try { d = await api('?action=comptes'); } catch (e) { main.removeAttribute('aria-busy'); return signaler(e, recharger); }
  main.removeAttribute('aria-busy');
  let version = d.version;

  /** Envoie une modification ; erreurs connues affichées dans `err`, le reste par signaler(). */
  async function envoyer(corps, err, bouton, ok) {
    if (bouton) bouton.disabled = true;
    try {
      const r = await api('', { ...corps, version });
      version = r.version;
      await recharger();
      annoncer(ok, { ton: 'ok' });
    } catch (e) {
      if (e.statut === 400 && ERREURS[e.corps?.erreur] && err) err.textContent = t(ERREURS[e.corps.erreur]);
      else signaler(e, recharger);
    } finally { if (bouton) bouton.disabled = false; }
  }

  const choixRole = (id, valeur, attrs = {}) => el('select', { id, ...attrs }, ...ROLES.map(r => el('option', { value: r, selected: r === valeur, texte: t('role_' + r) })));

  function ligne(c) {
    const nom = el('th', { scope: 'row' }, el('span', { texte: c.nom }), el('span', { class: 'ad-ligne-sous ad-ligne-sous--toujours', texte: c.env ? t('co_env') : (c.nom === moi ? t('co_vous') : t('co_cree', { p: c.par || '—' })) }));
    if (c.env) return el('tr', { 'data-compte': c.nom }, nom, el('td', { 'data-libelle': t('co_col_role'), texte: t('role_proprietaire') }), el('td', { 'data-libelle': t('co_col_statut'), texte: t('co_actif') }), el('td', { class: 'ad-meta', texte: t('co_env_aide') }));
    const id = 'co-' + c.nom.replace(/[^a-z0-9]/gi, '-');
    const err = el('p', { class: 'ad-err', id: id + '-err', role: 'alert' });
    const role = choixRole(id + '-role', c.role, { 'aria-describedby': id + '-err', disabled: c.nom === moi });
    role.addEventListener('change', () => envoyer({ action: 'compte', nom: c.nom, role: role.value, actif: c.actif }, err, role, t('co_ok_role', { n: c.nom })));
    const mdp = el('input', { id: id + '-mdp', type: 'password', autocomplete: 'new-password', minlength: 12 });
    const zoneMdp = el('div', { class: 'ad-champ ad-champ--ligne', hidden: true },
      el('label', { for: id + '-mdp', texte: t('co_nouveau_mdp', { n: c.nom }) }), mdp,
      el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: t('co_mdp_enregistrer'), onclick: ev => {
        if (mdp.value.length < 12) { err.textContent = t('co_err_mdp'); mdp.focus(); return; }
        envoyer({ action: 'compte', nom: c.nom, role: c.role, actif: c.actif, mdp: mdp.value }, err, ev.currentTarget, t('co_ok_mdp', { n: c.nom }));
      } }));
    mdp.addEventListener('input', () => { err.textContent = ''; });
    const actions = c.nom === moi ? [el('span', { class: 'ad-meta', texte: t('co_vous_aide') })] : [
      el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'aria-expanded': 'false', texte: t('co_changer_mdp'), onclick: ev => { zoneMdp.hidden = !zoneMdp.hidden; ev.currentTarget.setAttribute('aria-expanded', String(!zoneMdp.hidden)); if (!zoneMdp.hidden) mdp.focus(); } }),
      el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: c.actif ? t('co_desactiver') : t('co_reactiver'), onclick: ev => envoyer({ action: 'compte', nom: c.nom, role: c.role, actif: !c.actif }, err, ev.currentTarget, t(c.actif ? 'co_ok_desactive' : 'co_ok_reactive', { n: c.nom })) }),
      el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--danger', 'data-supprimer': c.nom, texte: t('co_supprimer'), onclick: ev => {
        if (!window.confirm(t('co_supprimer_confirmer', { n: c.nom }))) return;
        envoyer({ action: 'compte-supprimer', nom: c.nom }, err, ev.currentTarget, t('co_ok_supprime', { n: c.nom }));
      } }),
    ];
    return el('tr', { 'data-compte': c.nom, class: c.actif ? null : 'ad-inactif' }, nom,
      el('td', {}, el('label', { class: 'ad-cache', for: id + '-role', texte: t('co_role_de', { n: c.nom }) }), role),
      el('td', { 'data-libelle': t('co_col_statut'), texte: c.actif ? t('co_actif') : t('co_inactif') }),
      el('td', {}, el('div', { class: 'ad-actions' }, ...actions), zoneMdp, err));
  }

  const tableau = el('div', { class: 'ad-cadre' }, el('table', { class: 'ad-table ad-table--donnees ad-table--empile' },
    el('thead', {}, el('tr', {}, ...['co_col_nom', 'co_col_role', 'co_col_statut', 'co_col_actions'].map(k => el('th', { scope: 'col', texte: t(k) })))),
    el('tbody', {}, ...d.comptes.map(ligne))));

  /* Ajouter un compte */
  const errAjout = el('p', { class: 'ad-err', id: 'co-ajout-err', role: 'alert' });
  const form = el('form', { class: 'ad-carte ad-form-court', id: 'co-ajout', novalidate: true },
    el('h2', { texte: t('co_ajouter') }),
    el('div', { class: 'ad-champ' }, el('label', { for: 'co-nom', texte: t('co_nom') }), el('input', { id: 'co-nom', name: 'nom', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 40, 'aria-describedby': 'co-nom-aide co-ajout-err', required: true }), el('p', { class: 'ad-aide', id: 'co-nom-aide', texte: t('co_nom_aide') })),
    el('div', { class: 'ad-champ' }, el('label', { for: 'co-role', texte: t('co_col_role') }), choixRole('co-role', 'editeur', { name: 'role' })),
    el('div', { class: 'ad-champ' }, el('label', { for: 'co-mdp', texte: t('mot_de_passe') }), el('input', { id: 'co-mdp', name: 'mdp', type: 'password', autocomplete: 'new-password', minlength: 12, 'aria-describedby': 'co-mdp-aide co-ajout-err', required: true }), el('p', { class: 'ad-aide', id: 'co-mdp-aide', texte: t('co_mdp_aide') })),
    errAjout,
    el('button', { type: 'submit', class: 'ad-bt ad-bt--principal', texte: t('co_creer') }));
  form.addEventListener('input', () => { errAjout.textContent = ''; });
  form.addEventListener('submit', ev => {
    ev.preventDefault();
    const nom = form.nom.value.trim();
    if (!/^[a-z0-9][a-z0-9._-]{2,39}$/i.test(nom)) { errAjout.textContent = t('co_err_nom'); form.nom.focus(); return; }
    if (form.mdp.value.length < 12) { errAjout.textContent = t('co_err_mdp'); form.mdp.focus(); return; }
    envoyer({ action: 'compte', nouveau: true, nom, role: form.role.value, mdp: form.mdp.value }, errAjout, form.querySelector('[type=submit]'), t('co_ok_cree', { n: nom }));
  });

  const roles = el('dl', { class: 'ad-roles' }, ...ROLES.flatMap(r => [el('dt', { texte: t('role_' + r) }), el('dd', { texte: t('role_' + r + '_aide') })]));
  remplir(main, el('h1', { texte: t('co_titre') }), el('p', { class: 'ad-sous', texte: t('co_intro') }), apercu(d.comptes), roles, tableau, form);
}
