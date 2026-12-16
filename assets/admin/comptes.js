// Écran « Comptes » (propriétaire) : liste des personnes qui se connectent à l'admin, leur rôle, ajout, retrait.
// Les mots de passe sont hachés côté serveur (site:comptes) et ne reviennent jamais au navigateur.
import { t } from './i18n.js';
import { el, remplir } from './dom.js';

const ROLES = ['proprietaire', 'editeur', 'accueil'];
const ERREURS = { nom: 'co_err_nom', role: 'co_err_role', mdp: 'co_err_mdp', pris: 'co_err_pris', soi: 'co_err_soi' };

export async function afficherComptes(main, { api, annoncer, signaler, moi, jeton = () => '' }) {
  const recharger = () => afficherComptes(main, { api, annoncer, signaler, moi, jeton });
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

  /** Initiales d'un identifiant : « ama.k » → AK, « lea » → LE. */
  const initiales = nom => { const m = nom.split(/[._-]+/).filter(Boolean); return (m.length > 1 ? m[0][0] + m[1][0] : nom.slice(0, 2)).toUpperCase(); };
  const statut = actif => el('span', { class: 'ad-co-statut' + (actif ? '' : ' ad-co-statut--off'), 'data-co-statut': true, texte: actif ? t('co_actif') : t('co_inactif') });
  const tete = (c, sous, role) => el('div', { class: 'ad-co-tete' },
    el('span', { class: 'ad-co-init ad-co-init--' + role, 'data-co-init': true, 'aria-hidden': 'true', texte: initiales(c.nom) }),
    el('div', { class: 'ad-co-qui' }, el('span', { class: 'ad-co-nom', texte: c.nom }), el('span', { class: 'ad-ligne-sous ad-ligne-sous--toujours', texte: sous })));

  function ligne(c) {
    if (c.env) return el('li', { class: 'ad-co-carte', 'data-compte': c.nom },
      el('div', { class: 'ad-co-haut' }, tete(c, t('co_env'), 'proprietaire'), statut(true)),
      el('div', { class: 'ad-co-bas' }, el('span', { class: 'ad-co-role-fixe', texte: t('role_proprietaire') }), el('span', { class: 'ad-meta', texte: t('co_env_aide') })));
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
    /* Double vérification : réinitialiser celle d'un autre compte (téléphone perdu), sur sa propre ligne */
    const deuxF = c.nom === moi ? null : el('div', { class: 'ad-co-2fa' },
      el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-2fa-reinit': c.nom, texte: t('co_2fa_reinit'), onclick: async ev => {
        if (!window.confirm(t('co_2fa_confirmer', { n: c.nom }))) return;
        const bt = ev.currentTarget; bt.disabled = true;
        try {
          const r = await fetch('/.netlify/functions/admin-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jeton() }, body: JSON.stringify({ action: 'reinitialiser', nom: c.nom }) });
          if (!r.ok) throw Object.assign(new Error('2fa ' + r.status), { statut: r.status });
          annoncer(t('co_2fa_ok', { n: c.nom }), { ton: 'ok' });
        } catch (e) { signaler(e, recharger); } finally { bt.disabled = false; }
      } }));
    const sous = c.nom === moi ? t('co_vous') : t('co_cree', { p: c.par || '—' });
    return el('li', { class: 'ad-co-carte' + (c.actif ? '' : ' ad-inactif'), 'data-compte': c.nom },
      el('div', { class: 'ad-co-haut' }, tete(c, sous, c.role), statut(c.actif)),
      el('div', { class: 'ad-co-bas' },
        el('div', { class: 'ad-co-role' }, el('label', { class: 'ad-cache', for: id + '-role', texte: t('co_role_de', { n: c.nom }) }), role),
        el('div', { class: 'ad-actions' }, ...actions)),
      deuxF, zoneMdp, err);
  }

  const tableau = el('ul', { class: 'ad-co-liste', 'aria-label': t('co_titre') }, ...d.comptes.map(ligne));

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

  const roles = el('ul', { class: 'ad-co-roles' }, ...ROLES.map(r => el('li', { class: 'ad-co-role-carte', 'data-co-role-carte': r },
    el('span', { class: 'ad-co-pastille ad-co-init--' + r, 'aria-hidden': 'true' }),
    el('div', {}, el('strong', { texte: t('role_' + r) }), el('p', { class: 'ad-aide', texte: t('role_' + r + '_aide') })))));
  main.className = 'ad-main ad-main--comptes';
  remplir(main, el('h1', { texte: t('co_titre') }), el('p', { class: 'ad-sous', texte: t('co_intro') }),
    el('div', { class: 'ad-co' }, el('div', { class: 'ad-co-col' }, tableau, roles), form));
}
