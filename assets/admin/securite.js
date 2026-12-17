// Écran « Sécurité » (tout compte, tout rôle) : double vérification par code à 6 chiffres (appli d'authentification).
// Activer : QR code + clé à saisir à la main, puis un code pour confirmer. Couper : demande un code valable.
import { t } from './i18n.js';
import { el, remplir } from './dom.js';

const URL_2FA = '/.netlify/functions/admin-2fa';
const groupes = s => s.replace(/(.{4})/g, '$1 ').trim();

export async function afficherSecurite(main, { jeton, annoncer, signaler }) {
  const appel = async (corps) => {
    const r = await fetch(URL_2FA, { method: corps ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + jeton(), ...(corps ? { 'Content-Type': 'application/json' } : {}) }, body: corps ? JSON.stringify(corps) : undefined });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { window.dispatchEvent(new Event('ad:session-expiree')); throw Object.assign(new Error('session'), { statut: 401 }); }
    if (!r.ok) throw Object.assign(new Error(d.error || 'erreur'), { statut: r.status, corps: d });
    return d;
  };
  const recharger = () => afficherSecurite(main, { jeton, annoncer, signaler });
  main.className = 'ad-main ad-main--securite';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('h1', { texte: t('se_titre') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  let etat;
  try { etat = await appel(); } catch (e) { main.removeAttribute('aria-busy'); return signaler(e, recharger); }
  main.removeAttribute('aria-busy');

  const err = el('p', { class: 'ad-err', id: 'ad-2fa-err', role: 'alert' });
  const champCode = () => {
    const i = el('input', { id: 'ad-2fa-code', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9 ]*', maxlength: 7, 'aria-describedby': 'ad-2fa-err', required: true });
    i.addEventListener('input', () => { err.textContent = ''; });
    return el('div', { class: 'ad-champ' }, el('label', { for: 'ad-2fa-code', texte: t('se_code') }), i);
  };
  /** Envoie le code ; erreur « code » montrée sous le champ, le reste par signaler(). */
  const confirmer = (corps, ok) => async ev => {
    ev.preventDefault();
    const code = main.querySelector('#ad-2fa-code').value.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(code)) { err.textContent = t('se_err_code'); main.querySelector('#ad-2fa-code').focus(); return; }
    const bt = ev.currentTarget.querySelector('[type=submit]'); bt.disabled = true;
    try {
      const d = await appel({ ...corps, code }); annoncer(t(ok), { ton: 'ok' });
      if (Array.isArray(d.secours) && d.secours.length) montrerSecours(d.secours); else await recharger();
    }
    catch (e) {
      if (e.statut === 400) { err.textContent = t(e.corps?.erreur === 'expire' ? 'se_err_expire' : 'se_err_code'); main.querySelector('#ad-2fa-code').select(); }
      else signaler(e, recharger);
    } finally { bt.disabled = false; }
  };

  /** Codes de secours : montrés une seule fois, à copier, puis « J'ai noté mes codes » recharge l'écran. */
  const montrerSecours = codes => {
    const ok = el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-2fa-secours-ok': true, texte: t('se_secours_ok'), onclick: recharger });
    const copier = el('button', { type: 'button', class: 'ad-bt', texte: t('se_secours_copier'), onclick: async () => {
      try { await navigator.clipboard.writeText(codes.join('\n')); annoncer(t('se_secours_copie'), { ton: 'ok' }); } catch { /* copie refusée : les codes restent visibles */ }
    } });
    remplir(main, el('h1', { texte: t('se_titre') }),
      el('section', { class: 'ad-carte ad-se', 'aria-labelledby': 'ad-se-sec-t', 'data-2fa-secours': true },
        el('h2', { id: 'ad-se-sec-t', texte: t('se_secours_t') }),
        el('p', { class: 'ad-aide', texte: t('se_secours_aide') }),
        el('ol', { class: 'ad-se-codes' }, ...codes.map(c => el('li', {}, el('code', { texte: c })))),
        el('div', { class: 'ad-actions ad-se-act' }, copier, ok)));
    ok.focus();
  };

  const statut = el('p', { class: 'ad-se-statut' + (etat.actif ? ' ad-se-statut--on' : ''), 'data-2fa-statut': true, texte: t(etat.actif ? 'se_actif' : 'se_inactif') });
  const carte = el('section', { class: 'ad-carte ad-se', 'aria-labelledby': 'ad-se-t' },
    el('h2', { id: 'ad-se-t', texte: t('se_2fa') }), statut,
    el('p', { class: 'ad-aide', texte: t('se_2fa_aide') }));

  if (etat.actif) {
    const couper = el('button', { type: 'button', class: 'ad-bt ad-bt--danger', 'data-2fa-couper': true, texte: t('se_couper') });
    const nouveaux = el('button', { type: 'button', class: 'ad-bt', 'data-2fa-nouveaux': true, texte: t('se_nouveaux') });
    const actions = el('div', { class: 'ad-actions ad-se-act' }, nouveaux, couper);
    carte.append(el('p', { class: 'ad-meta', 'data-2fa-restants': true, texte: t('se_restants', { n: Number(etat.secours) || 0 }) }), actions);
    nouveaux.addEventListener('click', () => {
      const f = el('form', { class: 'ad-se-form', novalidate: true }, el('p', { class: 'ad-aide', texte: t('se_nouveaux_aide') }), champCode(), err,
        el('button', { type: 'submit', class: 'ad-bt ad-bt--principal', 'data-2fa-confirmer': true, texte: t('se_nouveaux_ok') }));
      f.addEventListener('submit', confirmer({ action: 'secours' }, 'se_nouveaux'));
      actions.replaceWith(f); f.querySelector('input').focus();
    });
    couper.addEventListener('click', () => {
      const f = el('form', { class: 'ad-se-form', novalidate: true }, el('p', { class: 'ad-aide', texte: t('se_couper_aide') }), champCode(), err,
        el('button', { type: 'submit', class: 'ad-bt ad-bt--danger', 'data-2fa-confirmer': true, texte: t('se_couper_ok') }));
      f.addEventListener('submit', confirmer({ action: 'desactiver' }, 'se_ok_coupe'));
      actions.replaceWith(f); f.querySelector('input').focus();
    });
  } else {
    const activer = el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-2fa-activer': true, texte: t('se_activer') });
    carte.append(activer);
    activer.addEventListener('click', async () => {
      activer.disabled = true;
      let p;
      try { p = await appel({ action: 'preparer' }); } catch (e) { activer.disabled = false; return signaler(e, recharger); }
      const f = el('form', { class: 'ad-se-form', novalidate: true },
        el('ol', { class: 'ad-se-etapes' },
          el('li', { texte: t('se_etape1') }),
          el('li', {}, el('span', { texte: t('se_etape2') }),
            el('div', { class: 'ad-se-qr' }, el('img', { src: p.qr, width: 180, height: 180, alt: t('se_qr_alt'), 'data-2fa-qr': true }),
              el('p', { class: 'ad-aide' }, el('span', { texte: t('se_cle') + ' ' }), el('code', { class: 'ad-se-cle', 'data-2fa-cle': true, texte: groupes(p.secret) })))),
          el('li', { texte: t('se_etape3') })),
        champCode(), err,
        el('button', { type: 'submit', class: 'ad-bt ad-bt--principal', 'data-2fa-confirmer': true, texte: t('se_confirmer') }));
      f.addEventListener('submit', confirmer({ action: 'activer', attente: p.attente }, 'se_ok_active'));
      activer.replaceWith(f); f.querySelector('#ad-2fa-code').focus();
    });
  }
  remplir(main, el('h1', { texte: t('se_titre') }), el('p', { class: 'ad-sous', texte: t('se_intro') }), carte);
}
