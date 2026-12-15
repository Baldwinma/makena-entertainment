// Écran « Ambassadeurs » (propriétaire) : candidatures, approbation avec code promo, refus, ventes, vente manuelle, notes.
// Appelle sans la changer la fonction admin-ambassadors (GET ?status, POST {id, action, …}).
import { t, etendre } from './i18n.js';
import { el, dollars, remplir } from './dom.js';
import { classement, blocApercu, nombre } from './apercu.js';

etendre({
  ambassadeurs: ['Ambassadeurs', 'Ambassadors'],
  am_titre: ['Ambassadeurs', 'Ambassadors'],
  am_intro: ['Candidatures, codes promo et ventes de chaque ambassadeur.', 'Applications, discount codes and sales for each ambassador.'],
  am_statut: ['Statut', 'Status'], am_tous: ['Tous', 'All'],
  am_pending: ['En attente', 'Pending'], am_approved: ['Approuvé', 'Approved'], am_rejected: ['Refusé', 'Rejected'],
  am_aucun: ['Aucun ambassadeur pour ce filtre.', 'No ambassador for this filter.'],
  am_billets: ['Billets : {n}', 'Tickets: {n}'], am_commission: ['Commission {m}', 'Commission {m}'],
  am_insta: ['Instagram', 'Instagram'], am_ville: ['Ville', 'City'], am_pourquoi: ['Pourquoi', 'Why'],
  am_connu: ['Nous a connus par', 'Heard about us via'], am_parrain: ['Code de parrainage', 'Referral code'], am_le: ['Candidature du', 'Applied on'],
  am_niveau: ['Niveau', 'Tier'], am_ca: ['Ventes', 'Sales'],
  am_code: ['Code promo', 'Discount code'], am_code_aide: ['Vide : un code est proposé à partir du prénom. L’approbation crée le code promo dans Stripe (remise de Réglages › Ambassadeurs) et envoie l’e-mail de bienvenue.', 'Empty: a code is made from the first name. Approving creates the discount code in Stripe (discount from Settings › Ambassadors) and sends the welcome email.'],
  am_notes: ['Notes internes', 'Internal notes'],
  am_approuver: ['Approuver', 'Approve'], am_refuser: ['Refuser', 'Reject'], am_enr_notes: ['Enregistrer les notes', 'Save notes'],
  am_err_code: ['Code refusé : 3 à 30 lettres, chiffres, « - » ou « _ ».', 'Code refused: 3 to 30 letters, digits, “-” or “_”.'],
  am_confirmer_refus: ['Refuser la candidature de {n} ?', 'Reject {n}’s application?'],
  am_changer_code: ['Remplacer le code', 'Replace the code'],
  am_err_nouveau_code: ['Saisissez un nouveau code : 3 à 30 lettres, chiffres, - ou _, différent de l’actuel.', 'Enter a new code: 3 to 30 letters, digits, - or _, different from the current one.'],
  am_ok_code: ['Nouveau code {c} pour {n} ; l’ancien code {a} est désactivé.', 'New code {c} for {n}; the old code {a} is disabled.'],
  am_ok_code_sans: ['Nouveau code {c} pour {n}. L’ancien code {a} n’a pas pu être désactivé : désactivez-le dans Stripe.', 'New code {c} for {n}. The old code {a} could not be disabled: disable it in Stripe.'],
  am_ok_refuse_sans: ['{n} refusé·e. Son code {a} n’a pas pu être désactivé : désactivez-le dans Stripe.', '{n} rejected. Their code {a} could not be disabled: disable it in Stripe.'],
  am_ok_approuve: ['{n} approuvé·e : code {c} créé dans Stripe, e-mail de bienvenue envoyé.', '{n} approved: code {c} created in Stripe, welcome email sent.'], am_ok_approuve_sans: ['{n} approuvé·e : code {c} créé dans Stripe. L’e-mail de bienvenue n’est pas parti : prévenez la personne.', '{n} approved: code {c} created in Stripe. The welcome email was not sent: tell the person.'], am_ok_refuse: ['Candidature de {n} refusée.', '{n}’s application rejected.'], am_ok_notes: ['Notes enregistrées.', 'Notes saved.'],
  am_ventes: ['Ventes', 'Sales'], am_ventes_vide: ['Aucune vente pour l’instant.', 'No sales yet.'],
  am_col_soiree: ['Soirée', 'Event'], am_col_client: ['Client', 'Customer'], am_col_billets: ['Billets', 'Tickets'], am_col_montant: ['Payé', 'Paid'], am_col_date: ['Date', 'Date'],
  am_vente: ['Ajouter une vente hors ligne', 'Add an offline sale'], am_soiree: ['Soirée', 'Event'], am_nb: ['Billets', 'Tickets'], am_montant: ['Montant payé ($)', 'Amount paid ($)'],
  am_ajouter: ['Ajouter la vente', 'Add sale'], am_err_vente: ['Indiquez la soirée, au moins 1 billet et un montant.', 'Enter the event, at least 1 ticket and an amount.'],
  am_ok_vente: ['Vente ajoutée : {s}.', 'Sale added: {s}.'],
  am_attente_1: ['candidature en attente', 'application waiting'], am_attente_n: ['candidatures en attente', 'applications waiting'], am_voir: ['Voir', 'View'],
  am_total: ['{n} actifs · {b} billets · {v} de ventes · {c} de commissions', '{n} active · {b} tickets · {v} in sales · {c} in commissions'],
  am_classement: ['Ventes par ambassadeur', 'Sales by ambassador'], am_classement_d: ['{c} · {n} billets', '{c} · {n} tickets'],
  am_classement_vide: ['Aucun ambassadeur approuvé pour l’instant.', 'No approved ambassador yet.'], am_ouvrir: ['Ouvrir la fiche', 'Open the record'],
});

const jour = iso => (iso ? new Date(iso).toLocaleDateString('en-CA') : '—');
const nomDe = a => [a.first_name, a.last_name].filter(Boolean).join(' ') || a.email || '—';

let demande = 0;
let tous = null; /* dernière liste complète (sans filtre) : la vue d'ensemble compte toujours tout le monde */
const CLASSEMENT = 5;

/** Tête de l'écran : d'abord ce qui attend une décision (candidatures, le bouton filtre la liste), puis les ventes
 *  par ambassadeur avec les totaux en une ligne. Compte toujours tout le monde, même si la liste est filtrée. */
function apercu(liste, ouvrir, voirAttente) {
  const approuves = liste.filter(a => a.status === 'approved');
  const attente = liste.filter(a => a.status === 'pending').length;
  const somme = k => liste.reduce((s, a) => s + (Number(a[k]) || 0), 0);
  const meilleurs = [...approuves].sort((a, b) => (b.total_revenue_cents || 0) - (a.total_revenue_cents || 0)).slice(0, CLASSEMENT);
  const ventes = classement(meilleurs.map(a => ({ cle: a.id, nom: nomDe(a), valeur: a.total_revenue_cents || 0, detail: t('am_classement_d', { c: a.discount_code || '—', n: nombre(a.tickets_sold || 0) }) })),
    { titre: t('am_classement'), format: dollars, vide: t('am_classement_vide'), action: l => ouvrir(l.cle), libelleAction: t('am_ouvrir') });
  ventes.querySelector('h2').after(el('p', { class: 'ad-meta ad-am-total', 'data-am-total': true,
    texte: t('am_total', { b: nombre(somme('tickets_sold')), v: dollars(somme('total_revenue_cents')), c: dollars(somme('commission_earned_cents')), n: nombre(approuves.length) }) }));
  return blocApercu('ambassadeurs',
    attente ? el('button', { type: 'button', class: 'ad-alerte-bt', 'data-am-attente': true, onclick: voirAttente },
      el('span', { class: 'ad-alerte-n', texte: nombre(attente) }), ' ',
      el('span', { texte: t(attente === 1 ? 'am_attente_1' : 'am_attente_n') }), ' ',
      el('span', { class: 'ad-alerte-voir', texte: t('am_voir') })) : null,
    ventes);
}
export async function afficherAmbassadeurs(main, ctx, filtre = '') {
  const n = ++demande;
  const { fonction, annoncer, signaler } = ctx;
  const recharger = () => afficherAmbassadeurs(main, ctx, filtre);
  main.className = 'ad-main ad-main--large';
  main.setAttribute('aria-busy', 'true');
  if (!main.querySelector('[data-am-liste]')) remplir(main, el('h1', { texte: t('am_titre') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  let res;
  /* filtre actif sans liste complète en mémoire (après une modification) : la relire d'abord, sans bloquer l'écran si elle échoue */
  if (filtre && !tous) { try { tous = (await fonction('admin-ambassadors')).ambassadors || []; } catch { tous = null; } }
  try { res = await fonction('admin-ambassadors', { query: filtre ? '?status=' + encodeURIComponent(filtre) : '' }); } catch (e) { if (n !== demande) return; main.removeAttribute('aria-busy'); return signaler(e, recharger); }
  if (n !== demande || (ctx.actif && !ctx.actif())) return;
  main.removeAttribute('aria-busy');
  const liste = res.ambassadors || [];
  if (!filtre) tous = liste;

  const fStatut = el('select', { id: 'am-statut', onchange: e => afficherAmbassadeurs(main, ctx, e.currentTarget.value) },
    el('option', { value: '', texte: t('am_tous') }), ...['pending', 'approved', 'rejected'].map(s => el('option', { value: s, texte: t('am_' + s), selected: s === filtre })));

  const action = (texte, attr, faire, classe = '') => el('button', { type: 'button', class: 'ad-bt ad-bt--petit ' + classe, [attr]: true, texte, onclick: async ev => { const bt = ev.currentTarget; bt.disabled = true; try { await faire(); } finally { bt.disabled = false; } } });

  function carte(a) {
    const nom = nomDe(a);
    const err = el('p', { class: 'ad-err', role: 'alert' });
    const poster = async (corps, ok) => {
      err.textContent = '';
      try { const r = await fonction('admin-ambassadors', { methode: 'POST', corps: { id: a.id, ...corps } }); tous = null; await recharger(); annoncer(typeof ok === 'function' ? ok(r || {}) : ok, { ton: 'ok' }); }
      catch (e) { err.textContent = e.corps?.error || t('err_reseau'); }
    };
    const idc = s => `am-${s}-${String(a.id).replace(/[^a-z0-9]/gi, '')}`;
    const champ = (s, libelle, attrs, aide) => el('div', { class: 'ad-champ' }, el('label', { for: idc(s), texte: libelle }), el(attrs.tag || 'input', { id: idc(s), name: s, ...attrs, tag: undefined }), aide ? el('p', { class: 'ad-aide', texte: aide }) : null);

    const code = champ('code', t('am_code'), { value: a.discount_code || '', autocomplete: 'off', autocapitalize: 'characters' }, a.status === 'approved' ? null : t('am_code_aide'));
    const notes = champ('notes', t('am_notes'), { tag: 'textarea', rows: 3, texte: a.notes || '' });
    const valeur = s => main.querySelector('#' + idc(s))?.value.trim() || '';
    const boutons = [];
    if (a.status !== 'approved') boutons.push(action(t('am_approuver'), 'data-am-approuver', async () => {
      if (valeur('code') && !/^[A-Z0-9_-]{3,30}$/i.test(valeur('code'))) { err.textContent = t('am_err_code'); main.querySelector('#' + idc('code')).focus(); return; }
      await poster({ action: 'approve', discountCode: valeur('code'), notes: valeur('notes') }, r => t(r.emailSent ? 'am_ok_approuve' : 'am_ok_approuve_sans', { n: nom, c: r.discountCode || '' }));
    }, 'ad-bt--principal'));
    /* ambassadeur approuvé : nouveau code ; la fonction désactive l'ancien chez Stripe */
    if (a.status === 'approved') boutons.push(action(t('am_changer_code'), 'data-am-code', async () => {
      const v = valeur('code').toUpperCase();
      if (!/^[A-Z0-9_-]{3,30}$/.test(v) || v === String(a.discount_code || '').toUpperCase()) { err.textContent = t('am_err_nouveau_code'); main.querySelector('#' + idc('code')).focus(); return; }
      await poster({ action: 'approve', discountCode: valeur('code'), notes: valeur('notes') }, r => t(r.oldCodeDisabled === false ? 'am_ok_code_sans' : 'am_ok_code', { n: nom, c: r.discountCode || v, a: a.discount_code || '' }));
    }));
    if (a.status !== 'rejected') boutons.push(action(t('am_refuser'), 'data-am-refuser', async () => {
      if (!window.confirm(t('am_confirmer_refus', { n: nom }))) return;
      await poster({ action: 'reject', notes: valeur('notes') }, r => t(r.codeDisabled === false ? 'am_ok_refuse_sans' : 'am_ok_refuse', { n: nom, a: a.discount_code || '' }));
    }, 'ad-bt--danger'));
    boutons.push(action(t('am_enr_notes'), 'data-am-notes', () => poster({ action: 'update_notes', notes: valeur('notes') }, t('am_ok_notes'))));

    const ventes = a.sales || [];
    const tableVentes = ventes.length ? el('div', { class: 'ad-cadre' }, el('table', { class: 'ad-table ad-table--donnees ad-table--empile' }, el('caption', { class: 'ad-cache', texte: t('am_ventes') }),
      el('thead', {}, el('tr', {}, ...[t('am_col_soiree'), t('am_col_client'), t('am_col_billets'), t('am_col_montant'), t('am_col_date')].map(h => el('th', { scope: 'col', texte: h })))),
      el('tbody', {}, ...ventes.map(v => el('tr', {}, el('th', { scope: 'row', texte: v.event_names || '—' }), el('td', { 'data-libelle': t('am_col_client'), texte: v.customer_name || '—' }),
        el('td', { 'data-libelle': t('am_col_billets'), texte: String(v.tickets_count ?? 0) }), el('td', { 'data-libelle': t('am_col_montant'), texte: dollars(v.amount_paid_cents || 0) }),
        el('td', { 'data-libelle': t('am_col_date'), texte: jour(v.purchased_at) })))))) : el('p', { class: 'ad-meta', texte: t('am_ventes_vide') });

    const vente = a.status === 'approved' ? el('div', { class: 'ad-sous-bloc' }, el('h3', { texte: t('am_vente') }),
      el('div', { class: 'ad-am-vente' }, champ('soiree', t('am_soiree'), { autocomplete: 'off' }), champ('billets', t('am_nb'), { type: 'number', min: 1, step: 1, value: 1, inputmode: 'numeric' }),
        champ('montant', t('am_montant'), { type: 'number', min: 0, step: '0.01', inputmode: 'decimal' })),
      action(t('am_ajouter'), 'data-am-vente', async () => {
        const soiree = valeur('soiree'), nb = Number(valeur('billets')), m = Number(valeur('montant'));
        if (!soiree || !(nb >= 1) || !(m >= 0) || valeur('montant') === '') { err.textContent = t('am_err_vente'); return; }
        await poster({ action: 'add_manual_sale', eventName: soiree, ticketsCount: Math.round(nb), amountPaidCents: Math.round(m * 100), discountCode: a.discount_code || undefined }, t('am_ok_vente', { s: soiree }));
      })) : null;

    const info = (k, v) => (v ? [el('dt', { texte: t(k) }), el('dd', { texte: v })] : []);
    const ton = a.status === 'approved' ? 'publie' : a.status === 'pending' ? 'brouillon' : 'archive';
    return el('details', { class: 'ad-resa', 'data-amb': a.id },
      el('summary', {},
        el('span', { class: 'ad-resa-t' }, el('span', { texte: nom }), el('span', { class: 'ad-meta', texte: a.email || '' })),
        el('span', { class: 'ad-meta', texte: [a.discount_code, t('am_billets', { n: a.tickets_sold || 0 }), a.status === 'approved' ? t('am_commission', { m: dollars(a.commission_earned_cents || 0) }) : null].filter(Boolean).join(' · ') }),
        el('span', { class: 'ad-statut ad-statut--' + ton, texte: t('am_' + a.status) || a.status })),
      el('div', { class: 'ad-resa-corps' },
        el('dl', { class: 'ad-infos' }, ...info('am_insta', a.instagram_handle ? '@' + String(a.instagram_handle).replace(/^@/, '') : null), ...info('am_ville', a.city),
          ...info('am_pourquoi', a.why), ...info('am_connu', a.how_heard), ...info('am_parrain', a.referral_code), ...info('am_le', jour(a.created_at)),
          ...info('am_niveau', a.tier === 'elite' ? 'Elite (8%)' : 'Scout (5%)'), ...info('am_ca', dollars(a.total_revenue_cents || 0))),
        el('div', { class: 'ad-am-form' }, code, notes), el('div', { class: 'ad-actions' }, ...boutons), err,
        el('h3', { texte: t('am_ventes') }), tableVentes, vente));
  }

  const ouvrir = id => {
    const fiche = main.querySelector(`[data-amb="${CSS.escape(String(id))}"]`);
    if (!fiche) return;
    fiche.open = true;
    fiche.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    fiche.querySelector('summary')?.focus({ preventScroll: true });
  };
  remplir(main, el('h1', { texte: t('am_titre') }), el('p', { class: 'ad-sous', texte: t('am_intro') }), tous ? apercu(tous, ouvrir, () => { fStatut.value = 'pending'; afficherAmbassadeurs(main, ctx, 'pending'); }) : null,
    el('div', { class: 'ad-filtres ad-filtres--seul' }, el('div', { class: 'ad-champ' }, el('label', { for: 'am-statut', texte: t('am_statut') }), fStatut)),
    el('div', { class: 'ad-cadre ad-resas', 'data-am-liste': true }, ...(liste.length ? liste.map(carte) : [el('p', { class: 'ad-vide', texte: t('am_aucun') })])));
}
