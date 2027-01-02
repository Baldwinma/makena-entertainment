// Écran « Sécurité » (tout compte, tout rôle) : double vérification par code à 6 chiffres (appli d'authentification).
// Activer : trois étapes (appli, QR code ou clé, code). Couper et créer de nouveaux codes de secours : un code valable.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { tete, echanger, feuille } from './mouvement.js';
import { section } from './ventes-pieces.js';

etendre({
  se_etat_oui: ['Active', 'On'], se_etat_non: ['Coupée', 'Off'], se_dire_oui: ['Activée : un code de votre téléphone est demandé à chaque connexion.', 'On: a code from your phone is asked at every login.'],
  se_t_secours: ['Codes de secours', 'Backup codes'], se_t_couper: ['Couper', 'Turn off'], se_t_activer: ['Activer', 'Turn on'], se_nv: ['Créer de nouveaux codes', 'Create new codes'],
  se_copier: ['Copier', 'Copy'], se_note: ['C’est noté', 'I saved them'],
});
const URL_2FA = '/.netlify/functions/admin-2fa', CODES = 8;
const groupes = s => s.replace(/(.{4})/g, '$1 ').trim();
let deja = null; /* dernier état montré : « Active » remplace « Coupée » en glissant */

export async function afficherSecurite(main, { jeton, annoncer, signaler }) {
  const appel = async corps => {
    const r = await fetch(URL_2FA, { method: corps ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + jeton(), ...(corps ? { 'Content-Type': 'application/json' } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { window.dispatchEvent(new Event('ad:session-expiree')); throw Object.assign(new Error('session'), { statut: 401 }); }
    if (!r.ok) throw Object.assign(new Error(d.error || 'erreur'), { statut: r.status, corps: d });
    return d;
  };
  const recharger = () => afficherSecurite(main, { jeton, annoncer, signaler });
  const zone = el('div', { 'data-se-zone': true }, squelette(t('chargement'), 'court')), cadre = el('div', { class: 'vz se' }, tete(t('se_titre')), zone);
  main.className = 'mka-main mka-main--securite';
  main.setAttribute('aria-busy', 'true');
  if (main.querySelector('.se')) zone.replaceChildren(...main.querySelector('[data-se-zone]').childNodes); /* rechargement : l'écran reste en place */
  remplir(main, cadre);
  let etat;
  try { [etat] = await Promise.all([appel(), feuille('comptes')]); } catch (e) { main.removeAttribute('aria-busy'); return signaler(e, recharger); }
  main.removeAttribute('aria-busy');
  if (!cadre.isConnected) return;

  const err = el('p', { class: 'mka-err', id: 'mka-2fa-err', role: 'alert' });
  /* téléphone perdu : un code de secours sert aussi à couper ou à créer de nouveaux codes */
  const secours = () => el('button', { type: 'button', class: 'vz-bt', 'data-2fa-avec-secours': true, texte: t('connexion_secours'), onclick: ev => {
    const i = main.querySelector('#mka-2fa-code'); i.dataset.secours = '1'; i.setAttribute('inputmode', 'text'); i.removeAttribute('pattern'); i.setAttribute('autocomplete', 'off'); i.maxLength = 11; i.value = '';
    main.querySelector('label[for=mka-2fa-code]').textContent = t('se_code_secours'); err.textContent = ''; ev.currentTarget.remove(); i.focus();
  } });
  const champCode = () => el('div', { class: 'mka-champ' }, el('label', { for: 'mka-2fa-code', texte: t('se_code') }),
    el('input', { id: 'mka-2fa-code', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9 ]*', maxlength: 7, 'aria-describedby': 'mka-2fa-err', required: true, oninput: () => { err.textContent = ''; } }));
  /** Envoie le code ; erreur « code » montrée sous le champ, le reste par signaler(). */
  const confirmer = (corps, ok) => async ev => {
    ev.preventDefault();
    const champ = main.querySelector('#mka-2fa-code'), deSecours = !!champ.dataset.secours, code = deSecours ? champ.value.trim() : champ.value.replace(/\s+/g, ''), faux = deSecours ? 'se_err_secours' : 'se_err_code';
    if (!(deSecours ? /^[a-z0-9]{4}[\s-]?[a-z0-9]{4}$/i : /^\d{6}$/).test(code)) { err.textContent = t(faux); champ.focus(); return; }
    const bt = ev.currentTarget.querySelector('[type=submit]'); bt.disabled = true;
    try {
      const d = await appel({ ...corps, code }); annoncer(t(ok), { ton: 'ok' });
      if (Array.isArray(d.secours) && d.secours.length) montrerSecours(d.secours); else await recharger();
    } catch (e) {
      if (e.statut === 400) { err.textContent = t(e.corps?.erreur === 'expire' ? 'se_err_expire' : faux); champ.select(); }
      else signaler(e, recharger);
    } finally { bt.disabled = false; }
  };
  const formCode = (aide, bouton, corps, ok, mal) => el('form', { class: 'se-form', novalidate: true, onsubmit: confirmer(corps, ok) }, aide ? el('p', { class: 'vz-s', texte: aide }) : null, champCode(), err, corps.action === 'activer' ? null : secours(),
    el('button', { type: 'submit', class: 'vz-bt ' + (mal ? 'vz-bt--mal' : 'vz-bt--plein'), 'data-2fa-confirmer': true, texte: bouton }));

  /** Codes de secours : montrés une seule fois, à copier, puis « C'est noté » recharge l'écran. */
  function montrerSecours(codes) {
    const ok = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-2fa-secours-ok': true, texte: t('se_note'), onclick: recharger });
    const copier = el('button', { type: 'button', class: 'vz-bt', texte: t('se_copier'), onclick: async () => {
      try { await navigator.clipboard.writeText(codes.join('\n')); annoncer(t('se_secours_copie'), { ton: 'ok' }); } catch { /* copie refusée : les codes restent visibles */ }
    } });
    echanger(zone, 1, section('se-codes', t('se_secours_t'), { attrs: { 'data-2fa-secours': true } }, el('p', { class: 'se-dire', texte: t('se_secours_aide') }),
      el('ol', { class: 'se-codes' }, ...codes.map((c, n) => el('li', { style: `--n:${n}` }, el('code', { texte: c })))), el('div', { class: 'se-duo' }, copier, ok)));
    ok.focus();
  }
  /** Bouton qui laisse sa place à son formulaire ; un seul code est demandé à la fois. */
  function geste(cle, texte, mal, faire) {
    const z = el('div', { class: 'se-zone' });
    const bt = el('button', { type: 'button', class: 'vz-bt' + (mal === true ? ' vz-bt--mal' : mal === 'plein' ? ' vz-bt--plein' : ''), ['data-2fa-' + cle]: true, texte, onclick: async () => {
      bt.disabled = true; const f = await faire(); bt.disabled = false; if (!f) return;
      for (const x of gestes) if (x.z !== z) remplir(x.z, x.bt);
      echanger(z, 0, f); z.querySelector('#mka-2fa-code').focus({ preventScroll: cle === 'activer' });
    } });
    z.append(bt); gestes.push({ z, bt });
    return z;
  }
  const gestes = [];

  const gros = el('span', { class: 'vz-gros se-gros' + (etat.actif ? '' : ' se-gros--non'), texte: t(etat.actif ? 'se_etat_oui' : 'se_etat_non') });
  const haut = el('section', { class: 'vz-sec', 'aria-labelledby': 'se-quoi' }, el('h2', { id: 'se-quoi', class: 'vz-quoi', texte: t('se_2fa') }), gros,
    el('p', { class: 'se-dire', 'data-2fa-statut': true, texte: t(etat.actif ? 'se_dire_oui' : 'se_inactif') }), etat.actif ? null : el('p', { class: 'se-dire', texte: t('se_2fa_aide') }));
  const reste = Math.min(CODES, Number(etat.secours) || 0);
  const suite = etat.actif
    ? el('div', { class: 'se-deux' },
      section('se-secours', t('se_t_secours'), {}, el('p', { 'data-2fa-restants': true, texte: t('se_restants', { n: Number(etat.secours) || 0 }) }),
        el('div', { class: 'se-restants', 'aria-hidden': 'true' }, ...Array.from({ length: CODES }, (_, n) => el('i', { class: n < reste ? 'oui' : null, style: `--n:${n}` }))), el('br'),
        geste('nouveaux', t('se_nv'), false, () => formCode(t('se_nouveaux_aide'), t('se_nouveaux_ok'), { action: 'secours' }, 'se_nouveaux'))),
      section('se-couper', t('se_t_couper'), {}, geste('couper', t('se_couper'), true, () => formCode(t('se_couper_aide'), t('se_couper'), { action: 'desactiver' }, 'se_ok_coupe', true))))
    : section('se-activer', t('se_t_activer'), {}, geste('activer', t('se_activer'), 'plein', async () => {
      let p;
      try { p = await appel({ action: 'preparer' }); } catch (e) { signaler(e, recharger); return null; }
      return el('ol', { class: 'se-etapes' }, el('li', { texte: t('se_etape1') }),
        el('li', {}, t('se_etape2'), el('div', { class: 'se-qr' }, el('img', { src: p.qr, width: 200, height: 200, alt: t('se_qr_alt'), 'data-2fa-qr': true }), el('p', {}, el('span', { class: 'vz-s', texte: t('se_cle') + ' ' }), el('code', { class: 'se-cle', 'data-2fa-cle': true, texte: groupes(p.secret) })))),
        el('li', {}, t('se_etape3'), el('div', { class: 'se-qr' }, formCode('', t('se_confirmer'), { action: 'activer', attente: p.attente }, 'se_ok_active'))));
    }));
  const change = deja !== null && deja !== !!etat.actif; deja = !!etat.actif;
  echanger(zone, 0, haut, suite);
  if (change) { gros.classList.add(etat.actif ? 'mv-monte' : 'mv-descend'); }
}
