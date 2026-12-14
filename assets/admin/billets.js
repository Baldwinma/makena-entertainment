// Écran « Billets et prix » : prix et places par palier (fonction existante admin-ticket-config, table ticket_config_overrides)
// puis billets ajoutés dans l'admin (site:billets), édités avec le formulaire généré par le schéma.
import { remplir } from './dom.js';
import { t, etendre } from './i18n.js';
import { creerFormulaire } from './formulaire.js';
import { tuiles, blocApercu, nombre } from './apercu.js';

etendre({
  bi_t_soirees: ['Billets en vente', 'Tickets on sale'], bi_t_paliers: ['{n} paliers', '{n} tiers'], bi_t_palier: ['1 palier', '1 tier'],
  bi_t_modifies: ['Prix ou places modifiés', 'Changed prices or seats'], bi_t_sur: ['sur {n} paliers', 'of {n} tiers'],
  bi_t_places: ['Places prévues', 'Planned seats'], bi_t_illimite: ['{n} palier sans limite', '{n} tier with no limit'], bi_t_illimites: ['{n} paliers sans limite', '{n} tiers with no limit'],
});

/** Vue d'ensemble : soirées, paliers modifiés, places prévues (paliers sans limite à part), d'après admin-ticket-config. */
function apercu(tickets) {
  const paliers = tickets.flatMap(x => x.tiers);
  const libres = paliers.filter(x => x.effectiveCapacity == null).length;
  const sur = n => (n === 1 ? t('bi_t_palier') : t('bi_t_paliers', { n: nombre(n) }));
  return blocApercu('billets', tuiles([
    { cle: 'soirees', libelle: t('bi_t_soirees'), valeur: nombre(tickets.length), sous: sur(paliers.length) },
    { cle: 'modifies', libelle: t('bi_t_modifies'), valeur: nombre(paliers.filter(x => x.hasOverride).length), sous: t('bi_t_sur', { n: nombre(paliers.length) }) },
    { cle: 'places', libelle: t('bi_t_places'), valeur: nombre(paliers.reduce((s, x) => s + (x.effectiveCapacity ?? 0), 0)), sous: libres ? t(libres === 1 ? 'bi_t_illimite' : 'bi_t_illimites', { n: nombre(libres) }) : null },
  ]));
}

function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'texte') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of enfants.flat()) if (x != null && x !== false) e.append(x);
  return e;
}
const montant = (c, devise) => `${(c / 100).toFixed(2)} ${String(devise || 'usd').toUpperCase()}`;

/** Message d'un échec : le refus du serveur s'il en donne un ; rien si la session a expiré (écran de connexion). */
const refus = e => (e?.statut === 401 ? '' : e?.corps?.error || e?.corps?.message || (e?.statut === 503 ? t('err_base') : t('err_reseau')));

/** Prix et places d'un palier ; `envoyer(corps)` appelle admin-ticket-config. */
function lignePalier(ticket, tier, envoyer, annoncer) {
  const id = `${ticket.id}-${tier.id}`;
  const prix = el('input', { id: 'px-' + id, 'data-prix': true, type: 'number', min: 0, step: '0.01', inputmode: 'decimal', value: (tier.effectivePrice / 100).toFixed(2) });
  const places = el('input', { id: 'pl-' + id, 'data-capacite': true, type: 'number', min: 0, step: 1, inputmode: 'numeric', placeholder: t('bi_illimite'), value: tier.effectiveCapacity ?? '' });
  const err = el('p', { class: 'ad-err', id: 'err-' + id, role: 'alert' });
  const bouton = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-enregistrer': true, texte: t('bi_enregistrer'), onclick: async () => {
    const c = Math.round(Number(prix.value) * 100);
    const cap = places.value === '' ? null : Number(places.value);
    if (prix.value === '' || !Number.isFinite(c) || c < 0) { err.textContent = t('bi_prix_err'); prix.focus(); return; }
    if (cap !== null && (!Number.isInteger(cap) || cap < 0)) { err.textContent = t('bi_places_err'); places.focus(); return; }
    err.textContent = ''; bouton.disabled = true;
    try { await envoyer({ ticketId: ticket.id, tierId: tier.id, priceCents: c, capacity: cap }); annoncer(t('bi_ok', { n: `${ticket.name} · ${tier.name}` }), { ton: 'ok' }); } catch (e) { err.textContent = refus(e); } finally { bouton.disabled = false; }
  } });
  for (const i of [prix, places]) i.addEventListener('input', () => { err.textContent = ''; });
  return el('tr', { 'data-palier': `${ticket.id}:${tier.id}` },
    el('th', { scope: 'row' }, tier.name, el('span', { class: 'ad-ligne-sous ad-ligne-sous--toujours', texte: `${t('bi_origine')} ${montant(tier.defaultPrice, ticket.currency)} · ${tier.defaultCapacity ?? '∞'}` })),
    el('td', {}, el('label', { class: 'ad-cache', for: 'px-' + id, texte: `${t('bi_prix')} ${tier.name}` }), prix),
    el('td', {}, el('label', { class: 'ad-cache', for: 'pl-' + id, texte: `${t('bi_places')} ${tier.name}` }), places),
    el('td', {}, bouton, err));
}

export async function afficherBillets(main, ctx) {
  const { api, annoncer, signaler, surChangement, actif = () => true, reprises = null, restaurer = null } = ctx;
  const rouvrir = (o = {}) => afficherBillets(main, { ...ctx, restaurer: null, ...o });
  main.className = 'ad-main ad-main--billets';
  remplir(main, el('h1', { texte: t('bi_titre') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  /* fonctions existantes : appel commun (session expirée gérée, refus du serveur lisible dans e.corps.error) */
  const config = corps => ctx.fonction('admin-ticket-config', corps ? { methode: 'POST', corps } : {});
  const reglages = corps => ctx.fonction('admin-settings', corps ? { methode: 'POST', corps } : {});
  const [cfg, site, regl, contenus] = await Promise.all([config().catch(() => null), api('?action=billets').catch(e => { signaler(e); return null; }), reglages().catch(() => null), ctx.fonction('admin-event-content').catch(() => null)]);
  if (!actif()) return;

  /* 1. Prix et places des billets en vente */
  const cherche = el('input', { id: 'bi-cherche', type: 'search', autocomplete: 'off', placeholder: t('bi_cherche_aide') });
  const lieux = new Map((contenus?.events || []).map(e => [e.id, e]));
  const blocLieu = ticket => {
    const c = lieux.get(ticket.id);
    if (!c) return null;
    const id = 'bi-lieu-' + String(ticket.id).replace(/[^a-z0-9_-]/gi, '');
    const champ = el('input', { id, value: c.hasOverride ? c.effectiveLocation : '', placeholder: c.defaultLocation || '', autocomplete: 'off' });
    const bt = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: t('bi_lieu_enr'), onclick: async () => {
      bt.disabled = true;
      const v = champ.value.trim();
      try {
        await ctx.fonction('admin-event-content', { methode: 'POST', corps: { ticketId: ticket.id, location: v } });
        annoncer(v ? t('bi_lieu_ok', { l: v }) : t('bi_lieu_defaut'), { ton: 'ok' });
      } catch (e) { const m = refus(e); if (m) annoncer(m, { ton: 'erreur' }); } finally { bt.disabled = false; }
    } });
    return el('div', { class: 'ad-bi-lieu', 'data-bi-lieu': ticket.id }, el('div', { class: 'ad-champ' }, el('label', { for: id, texte: t('bi_lieu') }), el('p', { class: 'ad-aide', texte: t('bi_lieu_aide') }), champ), bt);
  };
  const blocs = (cfg?.tickets || []).map((ticket, i) => el('details', { class: 'ad-billet', open: i === 0 || cfg.tickets.length <= 3, 'data-nom': `${ticket.name} ${ticket.id}`.toLowerCase() },
    el('summary', {}, el('span', { texte: ticket.name }), el('span', { class: 'ad-meta', texte: `${ticket.date || ''} · ${ticket.tiers.length} ${t(ticket.tiers.length > 1 ? 'bi_paliers' : 'bi_palier_1')}${ticket.tiers.some(x => x.hasOverride) ? ' · ' + t('bi_modifie') : ''}` })),
    el('div', { class: 'ad-cadre' }, el('table', { class: 'ad-table ad-table--paliers' },
      el('thead', {}, el('tr', {}, ...['bi_palier', 'bi_prix', 'bi_places', 'bi_action'].map(k => el('th', { scope: 'col', texte: t(k) })))),
      el('tbody', {}, ...ticket.tiers.map(tier => lignePalier(ticket, tier, config, annoncer))))), blocLieu(ticket)));
  cherche.addEventListener('input', () => { const q = cherche.value.trim().toLowerCase(); blocs.forEach(b => { b.hidden = !!q && !b.dataset.nom.includes(q); }); });
  const section1 = el('section', { class: 'ad-section', id: 'sec-1' }, el('h2', { texte: t('bi_prix_titre') }), el('p', { class: 'ad-aide', texte: t('bi_prix_aide') }),
    cfg ? el('div', {}, el('div', { class: 'ad-champ' }, el('label', { for: 'bi-cherche', texte: t('bi_cherche') }), cherche), ...blocs) : el('p', { class: 'ad-note', texte: t('err_base') }));

  /* 2. Billets ajoutés dans l'admin */
  let section2 = null, bouton = null, reprise = null;
  if (site) {
    let version = site.version;
    let changements = 0; /* saisie faite pendant un envoi : gardée, reste « non enregistrée » */
    const f = creerFormulaire(site.schema, restaurer || site.contenu, { surChangement: v => { if (v !== false) changements++; surChangement(v); } });
    reprise = restaurer ? null : reprises?.lire('billets');
    reprises?.suivre('billets', () => f.valeurs());
    if (restaurer) surChangement(true);
    bouton = el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-ad-action': 'billets', texte: t('bi_enregistrer_tout'), onclick: async () => {
      if (!f.verifier()) { annoncer(t('err_champs'), { ton: 'erreur' }); return; }
      bouton.disabled = true;
      const n = changements; try { const res = await api('', { action: 'billets', contenu: f.valeurs(), version }); version = res.version; if (changements !== n) { annoncer(t('bi_ok_site'), { ton: 'ok' }); return; } surChangement(false); reprises?.oublier('billets'); await rouvrir(); annoncer(t('bi_ok_site'), { ton: 'ok' }); } catch (e) { if (e.statut === 400 && e.corps?.erreurs) f.erreursServeur(e.corps.erreurs); signaler(e, () => rouvrir()); } finally { bouton.disabled = false; }
    } });
    section2 = el('div', { id: 'sec-2' }, f.element);
  }
  /* 3. Délai avant « complet » (réglage global, clé sold_out_delay_hours) */
  let section3 = null;
  if (regl) {
    const actuel = (regl.settings || []).find(x => x.key === 'sold_out_delay_hours')?.value ?? '24';
    const champ = el('input', { id: 'bi-delai', type: 'number', min: 1, step: 1, inputmode: 'numeric', value: actuel, 'aria-describedby': 'bi-delai-err' });
    const err = el('p', { class: 'ad-err', id: 'bi-delai-err', role: 'alert' });
    champ.addEventListener('input', () => { err.textContent = ''; champ.removeAttribute('aria-invalid'); });
    const enr = el('button', { type: 'button', class: 'ad-bt', 'data-bi-delai': true, texte: t('bi_delai_enr'), onclick: async () => {
      const v = champ.value.trim();
      if (!/^[1-9]\d*$/.test(v)) { err.textContent = t('bi_delai_err'); champ.setAttribute('aria-invalid', 'true'); champ.focus(); return; }
      enr.disabled = true;
      try { await reglages({ key: 'sold_out_delay_hours', value: String(Number(v)) }); annoncer(t('bi_delai_ok', { n: Number(v) }), { ton: 'ok' }); } catch (e) { err.textContent = refus(e); } finally { enr.disabled = false; }
    } });
    section3 = el('section', { class: 'ad-section', id: 'sec-3' }, el('h2', { texte: t('bi_delai_titre') }), el('p', { class: 'ad-aide', texte: t('bi_delai_aide') }),
      el('div', { class: 'ad-actions ad-actions--bas' }, el('div', { class: 'ad-champ ad-champ--court' }, el('label', { for: 'bi-delai', texte: t('bi_delai') }), champ), enr), err);
  }
  remplir(main, el('h1', { texte: t('bi_titre') }), el('p', { class: 'ad-sous', texte: t('bi_intro') }), cfg?.tickets?.length ? apercu(cfg.tickets) : null, section1, section3, section2, bouton ? el('div', { class: 'ad-barre' }, bouton) : null);
  if (reprise) annoncer(t('reprise_dispo'), { ton: 'erreur', action: { texte: t('reprise_restaurer'), faire: () => {
    reprises.oublier('billets');
    rouvrir({ restaurer: reprise }).then(() => annoncer(t('reprise_ok'), { ton: 'ok' }));
  } } });
}
