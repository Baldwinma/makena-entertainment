// Écran « Codes promo » (propriétaire) : liste des codes, création et modification dans un panneau au-dessus de la liste.
// Document app_settings « site:codes_promo » (admin-site ?action=reglage&nom=codes_promo) ; le paiement vérifie tout côté serveur.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { rangerBillets } from './billets-arbre.js';

etendre({
  codes_nav: ['Codes promo', 'Promo codes'],
  cp_titre: ['Codes promo', 'Promo codes'],
  cp_intro: ['Le client tape le code dans son panier. La remise ne s’applique qu’aux billets choisis ici.', 'Customers type the code in their cart. The discount only applies to the tickets chosen here.'],
  cp_creer: ['Créer un code', 'Create a code'], cp_modifier: ['Modifier', 'Edit'], cp_modifier_titre: ['Modifier {c}', 'Edit {c}'],
  cp_vide: ['Aucun code promo pour l’instant.', 'No promo code yet.'],
  cp_code: ['Code', 'Code'], cp_code_aide: ['3 à 30 caractères : lettres, chiffres et tirets. Le client peut le taper en minuscules.', '3 to 30 characters: letters, digits and dashes. Customers can type it in lowercase.'],
  cp_remise: ['Remise', 'Discount'], cp_pct: ['Pourcentage', 'Percentage'], cp_montant: ['Montant fixe', 'Fixed amount'],
  cp_valeur_pct: ['Pourcentage', 'Percentage'], cp_valeur_montant: ['Montant retiré', 'Amount off'],
  cp_montant_aide: ['Dans la devise du panier (€ ou $), jamais plus que le prix des billets concernés.', 'In the cart’s currency (€ or $), never more than the price of the tickets covered.'],
  cp_portee: ['Billets concernés', 'Tickets covered'], cp_tout: ['Tous les billets', 'All tickets'], cp_dest: ['Des destinations', 'Some destinations'], cp_billets: ['Des billets choisis', 'Chosen tickets'],
  cp_pass: ['Inclure les pass (3X, Elite, VIP…)', 'Include passes (3X, Elite, VIP…)'],
  cp_choisir_dest: ['Destinations', 'Destinations'], cp_choisir_billets: ['Billets', 'Tickets'], cp_cherche: ['Chercher un billet', 'Search a ticket'],
  cp_tout_choisir: ['Tous les billets de {x}', 'Every ticket of {x}'], cp_choisis: ['{n} choisis', '{n} selected'],
  cp_options: ['Limites', 'Limits'], cp_fin: ['Dernier jour (facultatif)', 'Last day (optional)'], cp_max: ['Utilisations maximum (facultatif)', 'Maximum uses (optional)'],
  cp_note: ['Note interne (facultatif)', 'Internal note (optional)'], cp_actif: ['Code actif', 'Code active'],
  cp_enregistrer: ['Enregistrer le code', 'Save the code'], cp_annuler: ['Annuler', 'Cancel'],
  cp_desactiver: ['Désactiver', 'Turn off'], cp_activer: ['Activer', 'Turn on'], cp_supprimer: ['Supprimer', 'Delete'],
  cp_supprimer_confirmer: ['Supprimer le code {c} ? Les clients ne pourront plus l’utiliser.', 'Delete the code {c}? Customers will no longer be able to use it.'],
  cp_ok: ['Code {c} enregistré.', 'Code {c} saved.'], cp_ok_suppr: ['Code {c} supprimé.', 'Code {c} deleted.'],
  cp_st_actif: ['Actif', 'Active'], cp_st_off: ['Désactivé', 'Off'], cp_st_expire: ['Expiré', 'Expired'], cp_st_epuise: ['Épuisé', 'Used up'],
  cp_usages: ['Utilisé {n} fois', 'Used {n} times'], cp_usages_max: ['Utilisé {n} / {m} fois', 'Used {n} / {m} times'], cp_jusque: ['jusqu’au {d}', 'until {d}'],
  cp_n_billets: ['{n} billets', '{n} tickets'], cp_plus_pass: ['pass compris', 'passes included'],
  cp_err_code: ['Entrez 3 à 30 lettres, chiffres ou tirets.', 'Enter 3 to 30 letters, digits or dashes.'], cp_err_pris: ['Ce code existe déjà.', 'This code already exists.'],
  cp_err_pct: ['Entrez un pourcentage entre 1 et 100.', 'Enter a percentage between 1 and 100.'], cp_err_montant: ['Entrez un montant supérieur à 0.', 'Enter an amount above 0.'],
  cp_err_dest: ['Choisissez au moins une destination.', 'Pick at least one destination.'], cp_err_billets: ['Choisissez au moins un billet.', 'Pick at least one ticket.'],
  cp_err_max: ['Entrez un nombre entier, 1 ou plus.', 'Enter a whole number, 1 or more.'],
});

const FORMAT = /^[A-Z0-9-]{3,30}$/;
const neuf = () => ({ code: '', actif: true, type: 'pourcentage', valeur: 10, portee: 'tout', pass: false, destinations: [], billets: [], fin: null, max: null, note: '' });
const auj = () => new Date().toISOString().slice(0, 10);
const dateLisible = d => new Date(d + 'T12:00:00Z').toLocaleDateString(document.documentElement.lang || 'fr', { day: 'numeric', month: 'long', year: 'numeric' });

/** État d'un code pour la liste : actif, désactivé, expiré, épuisé. */
export function etatCode(c, n = 0) {
  if (c.actif === false) return 'off';
  if (c.fin && auj() > c.fin) return 'expire';
  if (Number.isInteger(c.max) && n >= c.max) return 'epuise';
  return 'actif';
}

export async function afficherCodesPromo(main, ctx) {
  const { api, annoncer, signaler, actif = () => true } = ctx;
  const recharger = () => afficherCodesPromo(main, ctx);
  main.className = 'ad-main ad-main--codes';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('h1', { texte: t('cp_titre') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  let d, cfg, site;
  try {
    [d, cfg, site] = await Promise.all([api('?action=reglage&nom=codes_promo'), ctx.fonction('admin-ticket-config').catch(() => null), api('?action=billets').catch(() => null)]);
  } catch (e) { main.removeAttribute('aria-busy'); return signaler(e, recharger); }
  if (!actif()) return;
  main.removeAttribute('aria-busy');
  let version = d.version;
  const codes = d.contenu.codes || [];
  const usages = d.usages || {};
  const tickets = cfg?.tickets || [];
  const destinations = site?.destinations || [];
  const nomBillet = new Map(tickets.map(x => [x.id, x.name]));
  const nomDest = new Map(destinations.map(x => [x.id, x.titre]));

  async function enregistrer(liste, ok, err) {
    try {
      const r = await api('', { action: 'reglage', nom: 'codes_promo', contenu: { codes: liste }, version });
      version = r.version;
      await recharger();
      annoncer(ok, { ton: 'ok' });
      return true;
    } catch (e) {
      if (e.statut === 400 && e.corps?.erreurs?.length && err) { err.textContent = e.corps.erreurs.map(x => x.message?.[document.documentElement.lang === 'en' ? 'en' : 'fr'] || x.code).join(' · '); return false; }
      signaler(e, recharger);
      return false;
    }
  }

  const remiseTexte = c => (c.type === 'montant' ? `−${Number(c.valeur).toFixed(2).replace(/\.00$/, '')} €/$` : `−${c.valeur} %`);
  const porteeTexte = c => {
    if (c.portee === 'billets') return c.billets.length <= 2 ? c.billets.map(b => nomBillet.get(b.id) || b.id).join(', ') : t('cp_n_billets', { n: c.billets.length });
    const base = c.portee === 'destinations' ? c.destinations.map(x => nomDest.get(x.id) || x.id).join(', ') : t('cp_tout');
    return c.pass ? `${base} · ${t('cp_plus_pass')}` : base;
  };

  /* ───── panneau de création / modification ───── */
  const panneau = el('div', { 'data-cp-panneau': true, hidden: true });
  function ouvrir(i) {
    const c = structuredClone(i === null ? neuf() : codes[i]);
    const err = el('p', { class: 'ad-err', id: 'cp-err', role: 'alert' });
    const champErr = id => el('p', { class: 'ad-err', id: id + '-err', role: 'alert' });
    const code = el('input', { id: 'cp-code', value: c.code, maxlength: 30, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-describedby': 'cp-code-aide cp-code-err', class: 'ad-mono' });
    code.addEventListener('input', () => { const p = code.selectionStart; code.value = code.value.toUpperCase().replace(/\s/g, ''); code.setSelectionRange(p, p); });
    const radio = (nom, v, texte, coche) => el('label', { class: 'ad-cp-choix' }, el('input', { type: 'radio', name: nom, value: v, checked: coche }), el('span', { texte }));
    const valeur = el('input', { id: 'cp-valeur', type: 'number', value: c.valeur ?? '', 'aria-describedby': 'cp-valeur-aide cp-valeur-err' });
    /* pourcentage : barre glissante 1 → 100 % et valeur en gros ; montant : case à remplir */
    const sortie = el('output', { id: 'cp-valeur-sortie', class: 'ad-cp-pct', for: 'cp-valeur', 'aria-live': 'polite' });
    const majSortie = () => { sortie.textContent = `${valeur.value} %`; valeur.style.setProperty('--rempli', `${(Number(valeur.value) - 1) / 99 * 100}%`); };
    valeur.addEventListener('input', () => { if (valeur.type === 'range') majSortie(); });
    const libValeur = el('label', { for: 'cp-valeur' });
    const aideValeur = el('p', { class: 'ad-aide', id: 'cp-valeur-aide' });
    const typeFs = el('fieldset', { class: 'ad-cp-groupe' }, el('legend', { texte: t('cp_remise') }),
      el('div', { class: 'ad-cp-choix-ligne' }, radio('cp-type', 'pourcentage', t('cp_pct'), c.type === 'pourcentage'), radio('cp-type', 'montant', t('cp_montant'), c.type === 'montant')),
      el('div', { class: 'ad-champ ad-champ--court' }, el('div', { class: 'ad-cp-val-tete' }, libValeur, sortie), valeur, aideValeur, champErr('cp-valeur')));
    let typeAvant = null;
    const majType = () => {
      const m = typeFs.querySelector('input:checked').value === 'montant';
      libValeur.textContent = t(m ? 'cp_valeur_montant' : 'cp_valeur_pct'); aideValeur.textContent = m ? t('cp_montant_aide') : ''; aideValeur.hidden = !m;
      if (typeAvant === m) return;
      const avant = Number(valeur.value);
      if (m) Object.assign(valeur, { type: 'number', min: '0', step: 'any', inputMode: 'decimal', className: '' });
      else {
        Object.assign(valeur, { type: 'range', min: '1', max: '100', step: '1', className: 'ad-cp-curseur' });
        valeur.value = String(avant >= 1 && avant <= 100 ? Math.round(avant) : 10);
      }
      if (m && typeAvant !== null) valeur.value = '';
      if (m) valeur.removeAttribute('max');
      sortie.hidden = m; if (!m) majSortie(); typeAvant = m;
    };
    typeFs.addEventListener('change', majType); majType();

    /* portée */
    const choisisDest = new Set(c.destinations.map(x => x.id));
    const choisisBillets = new Set(c.billets.map(x => x.id));
    const destFs = el('fieldset', { class: 'ad-cp-sous', 'data-cp-dest': true }, el('legend', { texte: t('cp_choisir_dest') }),
      ...destinations.map(x => el('label', { class: 'ad-case' }, el('input', { type: 'checkbox', value: x.id, checked: choisisDest.has(x.id), onchange: e => { if (e.target.checked) choisisDest.add(x.id); else choisisDest.delete(x.id); } }), el('span', { texte: x.titre }))),
      champErr('cp-dest'));
    const compte = el('span', { class: 'ad-meta', 'aria-live': 'polite' });
    const majCompte = () => { compte.textContent = t('cp_choisis', { n: choisisBillets.size }); };
    const caseBillet = tk => el('label', { class: 'ad-case', 'data-nom': `${tk.name} ${tk.id}`.toLowerCase() },
      el('input', { type: 'checkbox', value: tk.id, 'data-cp-billet': tk.id, checked: choisisBillets.has(tk.id), onchange: e => { if (e.target.checked) choisisBillets.add(tk.id); else choisisBillets.delete(tk.id); majCompte(); } }),
      el('span', { texte: tk.name }));
    const groupes = rangerBillets(tickets, site?.rangement || {}, destinations).map(g => {
      const tout = el('input', { type: 'checkbox', 'aria-label': t('cp_tout_choisir', { x: g.titre }) });
      const det = el('details', { class: 'ad-cp-dest', open: g.tickets.some(x => choisisBillets.has(x.id)) },
        el('summary', {}, tout, el('span', { texte: g.titre }), el('span', { class: 'ad-meta', texte: String(g.tickets.length) })),
        el('div', { class: 'ad-cp-billets' }, ...g.tickets.map(caseBillet)));
      tout.addEventListener('click', e => e.stopPropagation());
      tout.addEventListener('change', () => { for (const b of det.querySelectorAll('[data-cp-billet]')) { if (b.closest('[hidden]')) continue; b.checked = tout.checked; if (tout.checked) choisisBillets.add(b.value); else choisisBillets.delete(b.value); } majCompte(); });
      return det;
    });
    const cherche = el('input', { id: 'cp-cherche', type: 'search', autocomplete: 'off' });
    cherche.addEventListener('input', () => {
      const q = cherche.value.trim().toLowerCase();
      for (const det of groupes) { let n = 0; for (const l of det.querySelectorAll('[data-nom]')) { l.hidden = !!q && !l.dataset.nom.includes(q); if (!l.hidden) n++; } det.hidden = n === 0; if (q && n) det.open = true; }
    });
    majCompte();
    const billetsFs = el('fieldset', { class: 'ad-cp-sous', 'data-cp-billets': true }, el('legend', {}, t('cp_choisir_billets'), ' ', compte),
      el('div', { class: 'ad-champ' }, el('label', { for: 'cp-cherche', texte: t('cp_cherche') }), cherche), ...groupes, champErr('cp-billets'));
    const pass = el('label', { class: 'ad-case', 'data-cp-pass': true }, el('input', { type: 'checkbox', role: 'switch', id: 'cp-pass', checked: !!c.pass }), el('span', { texte: t('cp_pass') }));
    const porteeFs = el('fieldset', { class: 'ad-cp-groupe' }, el('legend', { texte: t('cp_portee') }),
      el('div', { class: 'ad-cp-choix-ligne' }, radio('cp-portee', 'tout', t('cp_tout'), c.portee === 'tout'), radio('cp-portee', 'destinations', t('cp_dest'), c.portee === 'destinations'), radio('cp-portee', 'billets', t('cp_billets'), c.portee === 'billets')),
      destFs, billetsFs, pass);
    const majPortee = () => { const p = porteeFs.querySelector('input[name=cp-portee]:checked').value; destFs.hidden = p !== 'destinations'; billetsFs.hidden = p !== 'billets'; pass.hidden = p === 'billets'; };
    porteeFs.addEventListener('change', e => { if (e.target.name === 'cp-portee') majPortee(); }); majPortee();

    const fin = el('input', { id: 'cp-fin', type: 'date', value: c.fin || '' });
    const max = el('input', { id: 'cp-max', type: 'number', min: 1, step: 1, inputmode: 'numeric', value: c.max ?? '', 'aria-describedby': 'cp-max-err' });
    const note = el('input', { id: 'cp-note', maxlength: 200, value: c.note || '' });
    const actifCase = el('input', { type: 'checkbox', role: 'switch', id: 'cp-actif', checked: c.actif !== false });
    const form = el('form', { class: 'ad-carte ad-cp-form', novalidate: true },
      el('h2', { texte: i === null ? t('cp_creer') : t('cp_modifier_titre', { c: c.code }) }),
      el('div', { class: 'ad-champ' }, el('label', { for: 'cp-code', texte: t('cp_code') }), code, el('p', { class: 'ad-aide', id: 'cp-code-aide', texte: t('cp_code_aide') }), champErr('cp-code')),
      typeFs, porteeFs,
      el('fieldset', { class: 'ad-cp-groupe' }, el('legend', { texte: t('cp_options') }),
        el('div', { class: 'ad-cp-options' },
          el('div', { class: 'ad-champ' }, el('label', { for: 'cp-fin', texte: t('cp_fin') }), fin),
          el('div', { class: 'ad-champ' }, el('label', { for: 'cp-max', texte: t('cp_max') }), max, champErr('cp-max'))),
        el('div', { class: 'ad-champ' }, el('label', { for: 'cp-note', texte: t('cp_note') }), note),
        el('label', { class: 'ad-case' }, actifCase, el('span', { texte: t('cp_actif') }))),
      err,
      el('div', { class: 'ad-actions' }, el('button', { type: 'submit', class: 'ad-bt ad-bt--principal', 'data-cp-enregistrer': true, texte: t('cp_enregistrer') }),
        el('button', { type: 'button', class: 'ad-bt', texte: t('cp_annuler'), onclick: () => { panneau.hidden = true; remplir(panneau); } })));
    form.addEventListener('input', e => { const x = form.querySelector('#' + e.target.id + '-err'); if (x) x.textContent = ''; err.textContent = ''; });
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      for (const x of form.querySelectorAll('.ad-err')) x.textContent = '';
      const type = typeFs.querySelector('input:checked').value, portee = porteeFs.querySelector('input[name=cp-portee]:checked').value;
      const v = valeur.value === '' ? NaN : Number(valeur.value), m = max.value === '' ? null : Number(max.value);
      const fautes = [];
      if (!FORMAT.test(code.value)) fautes.push(['cp-code', 'cp_err_code']);
      else if (codes.some((x, j) => j !== i && x.code === code.value)) fautes.push(['cp-code', 'cp_err_pris']);
      if (type === 'pourcentage' && !(v >= 1 && v <= 100)) fautes.push(['cp-valeur', 'cp_err_pct']);
      if (type === 'montant' && !(v > 0 && v <= 10000)) fautes.push(['cp-valeur', 'cp_err_montant']);
      if (portee === 'destinations' && !choisisDest.size) fautes.push(['cp-dest', 'cp_err_dest']);
      if (portee === 'billets' && !choisisBillets.size) fautes.push(['cp-billets', 'cp_err_billets']);
      if (m !== null && !(Number.isInteger(m) && m >= 1)) fautes.push(['cp-max', 'cp_err_max']);
      if (fautes.length) {
        for (const [id, k] of fautes) form.querySelector('#' + id + '-err').textContent = t(k);
        (form.querySelector('#' + fautes[0][0]) || form.querySelector('#' + fautes[0][0] + '-err')).focus?.();
        return;
      }
      const nouveau = { code: code.value, actif: actifCase.checked, type, valeur: v, portee, pass: portee !== 'billets' && form.querySelector('#cp-pass').checked,
        destinations: portee === 'destinations' ? [...choisisDest].map(id => ({ id })) : [], billets: portee === 'billets' ? [...choisisBillets].map(id => ({ id })) : [],
        fin: fin.value || null, max: m, note: note.value.trim() };
      const bt = form.querySelector('[data-cp-enregistrer]'); bt.disabled = true;
      const liste = i === null ? [...codes, nouveau] : codes.map((x, j) => (j === i ? nouveau : x));
      await enregistrer(liste, t('cp_ok', { c: nouveau.code }), err);
      bt.disabled = false;
    });
    remplir(panneau, form);
    panneau.hidden = false;
    code.focus();
    panneau.scrollIntoView({ block: 'start' });
  }

  /* ───── liste ───── */
  const carte = (c, i) => {
    const n = usages[c.code] || 0, etat = etatCode(c, n);
    const bascule = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: c.actif === false ? t('cp_activer') : t('cp_desactiver'), onclick: async ev => {
      ev.currentTarget.disabled = true;
      await enregistrer(codes.map((x, j) => (j === i ? { ...x, actif: x.actif === false } : x)), t('cp_ok', { c: c.code }));
    } });
    return el('li', { class: 'ad-co-carte ad-cp-carte' + (etat === 'actif' ? '' : ' ad-inactif'), 'data-cp-code': c.code },
      el('div', { class: 'ad-co-haut' },
        el('div', { class: 'ad-cp-tete' }, el('span', { class: 'ad-cp-code ad-mono', texte: c.code }), el('span', { class: 'ad-cp-remise', texte: remiseTexte(c) })),
        el('span', { class: 'ad-co-statut' + (etat === 'actif' ? '' : ' ad-co-statut--off'), 'data-cp-etat': etat, texte: t('cp_st_' + etat) })),
      el('p', { class: 'ad-cp-portee', texte: porteeTexte(c) }),
      el('p', { class: 'ad-meta', texte: [Number.isInteger(c.max) ? t('cp_usages_max', { n, m: c.max }) : t('cp_usages', { n }), c.fin ? t('cp_jusque', { d: dateLisible(c.fin) }) : '', c.note || ''].filter(Boolean).join(' · ') }),
      el('div', { class: 'ad-actions' },
        el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-cp-modifier': c.code, texte: t('cp_modifier'), onclick: () => ouvrir(i) }), bascule,
        el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--danger', 'data-cp-supprimer': c.code, texte: t('cp_supprimer'), onclick: async ev => {
          if (!window.confirm(t('cp_supprimer_confirmer', { c: c.code }))) return;
          ev.currentTarget.disabled = true;
          await enregistrer(codes.filter((_, j) => j !== i), t('cp_ok_suppr', { c: c.code }));
        } })));
  };
  const creer = el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-cp-creer': true, texte: '+ ' + t('cp_creer'), onclick: () => ouvrir(null) });
  const liste = codes.length ? el('ul', { class: 'ad-co-liste', 'aria-label': t('cp_titre') }, ...codes.map(carte))
    : el('div', { class: 'ad-carte ad-cp-vide', 'data-cp-vide': true }, el('p', { texte: t('cp_vide') }));
  remplir(main, el('div', { class: 'ad-cp-entete' }, el('div', {}, el('h1', { texte: t('cp_titre') }), el('p', { class: 'ad-sous', texte: t('cp_intro') })), creer), panneau, liste);
}
