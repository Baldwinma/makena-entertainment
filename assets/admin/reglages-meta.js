// Réglages › Meta : tout au même endroit. Le pixel et le bandeau cookies (enregistrés avec la barre du bas), puis le jeton de l'API
// Conversions, écrit seulement (le serveur ne renvoie jamais sa valeur).
import { t, etendre } from './i18n.js';
import { el } from './dom.js';
import { section } from './ventes-pieces.js';
import { creerFormulaire } from './formulaire.js';

etendre({
  rg_meta_titre: ['Achats envoyés à Meta', 'Purchases sent to Meta'],
  rg_meta_aide: ['Avec ce jeton, le serveur envoie aussi chaque achat à Facebook et Instagram, même si un bloqueur de pub arrête le pixel. Seulement pour les visiteurs qui ont accepté.', 'With this token the server also sends each purchase to Facebook and Instagram, even when an ad blocker stops the pixel. Only for visitors who accepted.'],
  rg_pixel_titre: ['Pixel et bandeau cookies', 'Pixel and cookie banner'],
  rg_pixel_aide: ['Le pixel compte les visites et les achats de vos pubs Facebook et Instagram. Il ne se charge qu’après « Accepter » dans le bandeau.', 'The pixel counts visits and purchases from your Facebook and Instagram ads. It only loads after “Accept” in the banner.'],
  rg_meta_ou: ['Où le trouver : Meta Events Manager › votre pixel › Paramètres › API Conversions › Générer un jeton d’accès.', 'Where to find it: Meta Events Manager › your pixel › Settings › Conversions API › Generate access token.'],
  rg_meta_aucun: ['Aucun jeton : seul le pixel du navigateur envoie les achats.', 'No token: only the browser pixel sends purchases.'],
  rg_meta_ok_etat: ['Jeton enregistré le {d} par {p}. Il n’est plus affiché, pour qu’il ne fuie pas.', 'Token saved on {d} by {p}. It is no longer shown, so it cannot leak.'],
  rg_meta_champ: ['Coller le jeton', 'Paste the token'], rg_meta_champ_remplacer: ['Coller un nouveau jeton (remplace l’actuel)', 'Paste a new token (replaces the current one)'],
  rg_meta_enregistrer: ['Enregistrer le jeton', 'Save the token'], rg_meta_supprimer: ['Supprimer le jeton', 'Delete the token'],
  rg_meta_confirmer: ['Supprimer le jeton Meta ? Les achats ne partiront plus que par le pixel du navigateur.', 'Delete the Meta token? Purchases will only go through the browser pixel.'],
  rg_meta_err: ['Ce n’est pas un jeton Meta : collez-le en entier, sans espace (lettres, chiffres, - et _).', 'This is not a Meta token: paste it whole, without spaces (letters, digits, - and _).'],
  rg_meta_ok: ['Jeton enregistré. Le serveur l’utilise d’ici une minute.', 'Token saved. The server uses it within a minute.'], rg_meta_suppr_ok: ['Jeton supprimé.', 'Token deleted.'],
});
const JETON_META = /^[A-Za-z0-9_-]{20,500}$/;

export async function ongletMeta(R) {
  const { api, annoncer, signaler, heure = x => x } = R.ctx;
  const { magasin } = R, [etat, { schema }] = await Promise.all([api('?action=meta-jeton'), magasin.lire('meta')]);
  /* pixel et bandeau : comme les autres réglages (barre du bas, versions précédentes) */
  const zone = el('div', { class: 'rg-champs' });
  let f, moi = false;
  function dessiner() {
    const depart = magasin.doc('meta').contenu;
    f = creerFormulaire(schema, depart, { surChangement: () => { const v = f.valeurs(); moi = true; try { magasin.poser('meta', JSON.stringify(v) === origine ? depart : v); } finally { moi = false; } } });
    const origine = JSON.stringify(f.valeurs());
    zone.replaceChildren(f.element);
  }
  dessiner();
  const err = el('p', { class: 'mka-err', id: 'rg-meta-err', role: 'alert', 'data-meta-err': true });
  const champ = el('input', { id: 'rg-meta-jeton', type: 'password', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'none', 'aria-describedby': 'rg-meta-err', 'data-meta-jeton': true, oninput: () => { err.textContent = ''; } });
  const envoyer = async (jeton, ok) => {
    try { await api('', { action: 'meta-jeton', jeton }); annoncer(t(ok), { ton: 'ok' }); await R.redessiner(); }
    catch (e) { if (e.statut === 400) { err.textContent = t('rg_meta_err'); champ.focus(); } else signaler(e, R.redessiner); }
  };
  const enregistrer = el('button', { type: 'submit', class: 'vz-bt vz-bt--plein', 'data-meta-enregistrer': true, texte: t('rg_meta_enregistrer') });
  const form = el('form', { class: 'rg-meta', novalidate: true, onsubmit: async ev => {
    ev.preventDefault();
    const v = champ.value.trim();
    if (!JETON_META.test(v)) { err.textContent = t('rg_meta_err'); champ.focus(); return; }
    enregistrer.disabled = true;
    try { await envoyer(v, 'rg_meta_ok'); } finally { enregistrer.disabled = false; }
  } },
  el('p', { class: 'rg-jeton' + (etat.enregistre ? ' rg-jeton--oui' : ''), role: 'status', 'data-meta-etat': true, texte: etat.enregistre ? t('rg_meta_ok_etat', { d: heure(etat.le), p: etat.par || '' }) : t('rg_meta_aucun') }),
  el('div', { class: 'mka-champ' }, el('label', { for: 'rg-meta-jeton', texte: t(etat.enregistre ? 'rg_meta_champ_remplacer' : 'rg_meta_champ') }), champ, err),
  enregistrer,
  etat.enregistre ? el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-meta-supprimer': true, texte: t('rg_meta_supprimer'), onclick: async () => { if (window.confirm(t('rg_meta_confirmer'))) await envoyer('', 'rg_meta_suppr_ok'); } }) : null,
  el('p', { class: 'vz-s', texte: t('rg_meta_ou') }));
  return { noeuds: [section('rg-pixel', t('rg_pixel_titre'), { attrs: { 'data-rg': 'pixel' } }, el('p', { class: 'rg-lire', texte: t('rg_pixel_aide') }), zone),
    section('rg-meta', t('rg_meta_titre'), { attrs: { 'data-rg': 'meta' } }, el('p', { class: 'rg-lire', texte: t('rg_meta_aide') }), form)],
  maj(nom) { if (!moi && nom === 'meta') dessiner(); }, juger: () => f.verifier(),
  refuser(n, chemin, message, erreurs) { if (n !== 'meta') return false; f.erreursServeur(erreurs); return true; } };
}
