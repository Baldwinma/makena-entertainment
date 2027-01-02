// Codes promo : créer ou modifier un code dans le panneau. Le coupon en haut se remplit pendant qu'on règle.
import { t, etendre, pct } from './i18n.js';
import { el } from './dom.js';
import { ouvrirPanneau } from './ventes-panneau.js';
import { coupon } from './codes-promo-coupon.js';
import { choixBillets } from './codes-promo-billets.js';
import { montrer } from './ouverture.js';

etendre({
  cp_creer: ['Créer un code', 'Create a code'], cp_creer_d: ['Le coupon se remplit pendant que vous réglez.', 'The coupon fills in as you go.'], cp_utilise: ['Utilisé {n} fois', 'Uses: {n}'],
  cp_code: ['Code', 'Code'], cp_code_aide: ['3 à 30 caractères : lettres, chiffres et tirets. Le client peut le taper en minuscules.', '3 to 30 characters: letters, digits and dashes. Customers can type it in lowercase.'],
  cp_remise: ['Remise', 'Discount'], cp_pct: ['En %', 'By %'], cp_montant: ['Montant fixe', 'Fixed amount'], cp_valeur_pct: ['Pourcentage', 'Percentage'], cp_valeur_montant: ['Montant retiré', 'Amount off'],
  cp_montant_aide: ['Dans la devise du panier (€ ou $), jamais plus que le prix des billets concernés.', 'In the cart’s currency (€ or $), never more than the price of the tickets covered.'],
  cp_portee: ['Marche sur', 'Works on'], cp_p_tout: ['Tout', 'All'], cp_dest: ['Destinations', 'Destinations'], cp_billets: ['Au choix', 'Pick'],
  cp_choisir_dest: ['Destinations', 'Destinations'], cp_pass: ['Marche aussi sur les pass (3X, Elite, VIP…)', 'Also works on passes (3X, Elite, VIP…)'],
  cp_fin: ['Dernier jour (facultatif)', 'Last day (optional)'], cp_max: ['Utilisations maximum (facultatif)', 'Maximum uses (optional)'], cp_max_ex: ['Sans limite', 'No limit'],
  cp_note: ['Note, visible seulement ici', 'Note, only visible here'], cp_actif: ['Code actif', 'Code active'],
  cp_enregistrer: ['Enregistrer', 'Save'], cp_supprimer: ['Supprimer le code', 'Delete the code'], cp_perdu: ['Les changements de {c} ne sont pas enregistrés.', 'Changes to {c} are not saved.'], cp_nouveau: ['ce code', 'this code'], cp_reprendre: ['Reprendre', 'Resume'],
  cp_supprimer_confirmer: ['Supprimer le code {c} ? Les clients ne pourront plus l’utiliser. Pour l’arrêter un moment, coupez-le plutôt.', 'Delete the code {c}? Customers will no longer be able to use it. To pause it, turn it off instead.'],
  cp_err_code: ['Entrez 3 à 30 lettres, chiffres ou tirets.', 'Enter 3 to 30 letters, digits or dashes.'], cp_err_pris: ['Ce code existe déjà.', 'This code already exists.'],
  cp_err_pct: ['Entrez un pourcentage entre 1 et 100.', 'Enter a percentage between 1 and 100.'], cp_err_montant: ['Entrez un montant supérieur à 0.', 'Enter an amount above 0.'],
  cp_err_dest: ['Choisissez au moins une destination.', 'Pick at least one destination.'], cp_err_billets: ['Choisissez au moins un billet.', 'Pick at least one ticket.'], cp_err_max: ['Entrez un nombre entier, 1 ou plus.', 'Enter a whole number, 1 or more.'],
});

const FORMAT = /^[A-Z0-9-]{3,30}$/;
export const codeNeuf = () => ({ code: '', actif: true, type: 'pourcentage', valeur: 10, portee: 'tout', pass: false, destinations: [], billets: [], fin: null, max: null, note: '' });

/** Erreurs d'un code : [[champ, clé du texte]]. `autres` : codes déjà pris. */
export function fautesCode(c, autres) {
  const f = [];
  if (!FORMAT.test(c.code)) f.push(['cp-code', 'cp_err_code']); else if (autres.includes(c.code)) f.push(['cp-code', 'cp_err_pris']);
  if (c.type === 'pourcentage' && !(c.valeur >= 1 && c.valeur <= 100)) f.push(['cp-valeur', 'cp_err_pct']);
  if (c.type === 'montant' && !(c.valeur > 0 && c.valeur <= 10000)) f.push(['cp-valeur', 'cp_err_montant']);
  if (c.portee === 'destinations' && !c.destinations.length) f.push(['cp-dest', 'cp_err_dest']);
  if (c.portee === 'billets' && !c.billets.length) f.push(['cp-billets', 'cp_err_billets']);
  if (c.max !== null && !(Number.isInteger(c.max) && c.max >= 1)) f.push(['cp-max', 'cp_err_max']);
  return f;
}

/** Choix en segments : boutons radio, la bulle glisse vers celui qui est choisi. */
function segments(nom, libelle, options, valeur, surChoix) {
  const fs = el('fieldset', { class: 'cp-seg-f' }, el('legend', { texte: libelle }), el('div', { class: 'cp-seg', style: `--n:${options.length}` }, el('i', { 'aria-hidden': 'true' }),
    ...options.map(([v, texte]) => el('label', {}, el('input', { type: 'radio', name: nom, value: v, checked: v === valeur }), el('span', { texte })))));
  const placer = v => fs.querySelector('.cp-seg').style.setProperty('--i', options.findIndex(o => o[0] === v));
  fs.addEventListener('change', e => { if (e.target.name === nom) { placer(e.target.value); surChoix(e.target.value); } });
  placer(valeur);
  return fs;
}

/**
 * ctx : { donnees: { tickets, rangement, destinations, noms }, usages, autres(code) → codes pris, enregistrer(code, avant, err) → bool, supprimer(code) → bool, annoncer, actif }.
 * `depart` : code à modifier, ou null pour un nouveau ; `brouillon` : saisie reprise.
 */
export function ouvrirCode(ctx, depart, brouillon = null) {
  const { donnees } = ctx, c = structuredClone(brouillon || depart || codeNeuf()), debut = JSON.stringify(depart || codeNeuf());
  let fini = false, envoi = null;
  const vif = coupon({ noms: donnees.noms, destinations: donnees.destinations, attrs: { 'data-cp-vif': true } });
  const change = () => vif.peindre(c);
  const faute = id => el('p', { class: 'mka-err', id: id + '-err', role: 'alert' });
  const champ = (x, libelle, aide, avecErreur) => { x.setAttribute('aria-describedby', [aide && x.id + '-aide', avecErreur && x.id + '-err'].filter(Boolean).join(' ')); return el('div', { class: 'mka-champ' }, el('label', { for: x.id, texte: libelle }), x, aide ? el('p', { class: 'vz-s', id: x.id + '-aide', texte: aide }) : null, avecErreur ? faute(x.id) : null); };

  const code = el('input', { id: 'cp-code', value: c.code, maxlength: 30, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  code.addEventListener('input', () => { const p = code.selectionStart; c.code = code.value = code.value.toUpperCase().replace(/\s/g, ''); code.setSelectionRange(p, p); });

  /* remise : barre glissante 1 → 100 %, ou montant à remplir */
  const valeur = el('input', { id: 'cp-valeur', 'aria-describedby': 'cp-valeur-aide cp-valeur-err' }), sortie = el('output', { id: 'cp-valeur-sortie', class: 'vz-num cp-sortie', for: 'cp-valeur' });
  const libValeur = el('label', { for: 'cp-valeur' }), aideValeur = el('p', { class: 'vz-s', id: 'cp-valeur-aide', texte: t('cp_montant_aide') });
  const lireValeur = () => { c.valeur = valeur.value === '' ? NaN : Number(valeur.value); sortie.textContent = pct(valeur.value); valeur.style.setProperty('--rempli', `${(c.valeur - 1) / 99 * 100}%`); };
  function poserType(v) {
    const m = v === 'montant', memeType = c.type === v; c.type = v;
    libValeur.textContent = t(m ? 'cp_valeur_montant' : 'cp_valeur_pct'); aideValeur.hidden = !m; sortie.hidden = m;
    valeur.removeAttribute('max');
    if (m) Object.assign(valeur, { type: 'number', min: '0', step: 'any', inputMode: 'decimal', className: '' }); else Object.assign(valeur, { type: 'range', min: '1', max: '100', step: '1', className: 'mka-cp-curseur cp-curseur' });
    valeur.value = memeType && c.valeur ? String(c.valeur) : m ? '' : '10';
    lireValeur();
  }
  valeur.addEventListener('input', lireValeur);
  const remise = el('div', { class: 'cp-bloc' }, segments('cp-type', t('cp_remise'), [['pourcentage', t('cp_pct')], ['montant', t('cp_montant')]], c.type, poserType),
    el('div', { class: 'mka-champ' }, el('div', { class: 'cp-val-t' }, libValeur, sortie), valeur, aideValeur, faute('cp-valeur')));
  poserType(c.type);

  /* billets concernés */
  const dests = new Set(c.destinations.map(x => x.id)), billets = new Set(c.billets.map(x => x.id)), enListe = s => [...s].map(id => ({ id }));
  const destFs = el('fieldset', { class: 'cp-sous', 'data-cp-dest': true }, el('legend', { class: 'mka-cache', texte: t('cp_choisir_dest') }), ...donnees.destinations.map(x => el('label', { class: 'cp-case' }, el('span', { texte: x.titre }),
    el('input', { type: 'checkbox', value: x.id, checked: dests.has(x.id), onchange: e => { if (e.target.checked) dests.add(x.id); else dests.delete(x.id); c.destinations = enListe(dests); change(); } }))), faute('cp-dest'));
  const billetsFs = choixBillets({ ...donnees, choisis: billets, erreur: faute('cp-billets'), surChange: () => { c.billets = enListe(billets); effacer('cp-billets'); change(); } });
  const pass = el('label', { class: 'cp-inter', 'data-cp-pass': true }, el('span', { texte: t('cp_pass') }), el('input', { type: 'checkbox', role: 'switch', id: 'cp-pass', checked: !!c.pass, onchange: e => { c.pass = e.target.checked; } }));
  const poserPortee = v => { c.portee = v; montrer(destFs, v === 'destinations'); montrer(billetsFs, v === 'billets'); montrer(pass, v !== 'billets'); };
  const portee = el('div', { class: 'cp-bloc' }, segments('cp-portee', t('cp_portee'), [['tout', t('cp_p_tout')], ['destinations', t('cp_dest')], ['billets', t('cp_billets')]], c.portee, poserPortee), destFs, billetsFs, pass);
  poserPortee(c.portee);

  const fin = el('input', { id: 'cp-fin', type: 'date', value: c.fin || '', oninput: () => { c.fin = fin.value || null; } });
  const max = el('input', { id: 'cp-max', type: 'number', min: 1, step: 1, inputmode: 'numeric', placeholder: t('cp_max_ex'), value: c.max ?? '', oninput: () => { c.max = max.value === '' ? null : Number(max.value); } });
  const note = el('input', { id: 'cp-note', maxlength: 200, value: c.note || '', oninput: () => { c.note = note.value; } });
  const marche = el('label', { class: 'cp-inter' }, el('span', { texte: t('cp_actif') }), el('input', { type: 'checkbox', role: 'switch', id: 'cp-actif', checked: c.actif !== false, onchange: e => { c.actif = e.target.checked; } }));

  const err = el('p', { class: 'mka-err', id: 'cp-err', role: 'alert' });
  const bt = el('button', { type: 'submit', class: 'vz-bt vz-bt--plein', 'data-cp-enregistrer': true, texte: t(depart ? 'cp_enregistrer' : 'cp_creer') });
  const jeter = depart ? el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-cp-supprimer': depart.code, texte: t('cp_supprimer'), onclick: async () => {
    if (!window.confirm(t('cp_supprimer_confirmer', { c: depart.code }))) return;
    jeter.disabled = bt.disabled = true; fini = true;
    if (!await ctx.supprimer(depart.code)) { fini = false; jeter.disabled = bt.disabled = false; }
  } }) : null;
  const form = el('form', { class: 'cp-form', 'data-cp-form': true, novalidate: true }, vif.noeud, champ(code, t('cp_code'), t('cp_code_aide'), true), remise, portee,
    el('div', { class: 'cp-paire' }, champ(fin, t('cp_fin')), champ(max, t('cp_max'), null, true)), champ(note, t('cp_note')), marche, jeter, el('div', { class: 'cp-pied' }, err, bt));
  const effacer = id => { const x = form.querySelector('#' + id + '-err'); if (x) x.textContent = ''; err.textContent = ''; };
  form.addEventListener('input', e => { effacer(e.target.closest('[data-cp-dest]') ? 'cp-dest' : e.target.id || 'cp-err'); change(); });
  form.addEventListener('change', change);
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    form.querySelectorAll('.mka-err').forEach(x => { x.textContent = ''; });
    /* seule la portée choisie est gardée */
    const net = { code: c.code, actif: c.actif !== false, type: c.type, valeur: c.valeur, portee: c.portee, pass: c.portee !== 'billets' && !!c.pass, destinations: c.portee === 'destinations' ? c.destinations : [], billets: c.portee === 'billets' ? c.billets : [], fin: c.fin || null, max: c.max, note: (c.note || '').trim() };
    const fautes = fautesCode(net, ctx.autres(depart?.code));
    if (fautes.length) {
      for (const [id, k] of fautes) form.querySelector(`#${id}-err`).textContent = t(k);
      const premier = form.querySelector('#' + fautes[0][0]) || form.querySelector(`#${fautes[0][0]}-err`).closest('fieldset');
      premier.focus?.(); premier.scrollIntoView({ block: 'center' });
      return;
    }
    if (envoi) return;
    bt.disabled = form.inert = true; /* rien ne se tape pendant l'envoi : ce serait perdu */
    envoi = ctx.enregistrer(net, depart?.code ?? null, err).then(ok => { fini = ok; });
    try { await envoi; } finally { envoi = null; if (!fini) bt.disabled = form.inert = false; }
  });
  ouvrirPanneau({ titre: t(depart ? 'cp_modifier_titre' : 'cp_creer', { c: depart?.code }), sous: depart ? t('cp_utilise', { n: ctx.usages[depart.code] || 0 }) : t('cp_creer_d'), cle: 'code',
    /* panneau fermé par erreur : la saisie se reprend d'un toucher */
    surFermeture: async () => { if (envoi) await envoi; if (!fini && ctx.actif() && JSON.stringify(c) !== debut) ctx.annoncer(t('cp_perdu', { c: c.code || t('cp_nouveau') }), { action: { texte: t('cp_reprendre'), faire: () => { ctx.annoncer(''); ctx.reprendre(depart?.code, c); } } }); } }, form);
  change();
}
