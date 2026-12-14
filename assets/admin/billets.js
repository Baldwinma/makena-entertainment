// Écran « Billets et prix » : prix et places par palier (fonction existante admin-ticket-config, table ticket_config_overrides)
// puis billets ajoutés dans l'admin (site:billets), édités avec le formulaire généré par le schéma.
import { remplir } from './dom.js';
import { t, etendre } from './i18n.js';
import { creerFormulaire } from './formulaire.js';
import { arbreBillets } from './billets-arbre.js';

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

etendre({
  rel_titre: ['Modifier les releases', 'Edit releases'], rel_nom: ['Nom de la release {n}', 'Release {n} name'],
  rel_prix: ['Prix', 'Price'], rel_places: ['Places', 'Seats'], rel_illimite: ['Illimité', 'Unlimited'],
  rel_retirer: ['Retirer', 'Remove'], rel_retirer_x: ['Retirer {x}', 'Remove {x}'], rel_retirees: ['Retirées :', 'Removed:'],
  rel_retablir: ['Rétablir {x}', 'Restore {x}'], rel_ajouter: ['+ Ajouter une release', '+ Add a release'], rel_nouvelle: ['Nouvelle release', 'New release'],
  rel_enregistrer: ['Enregistrer les releases', 'Save releases'], rel_ok: ['Releases de {x} enregistrées.', '{x} releases saved.'],
  rel_err_nom: ['Donnez un nom à chaque release.', 'Give every release a name.'], rel_err_prix: ['Entrez un prix de 0 ou plus.', 'Enter a price of 0 or more.'],
  rel_err_places: ['Places : un nombre entier, ou vide pour illimité.', 'Seats: a whole number, or empty for unlimited.'], rel_err_vide: ['Gardez au moins une release.', 'Keep at least one release.'],
  rel_confirmer: ['Retirer {x} de la vente ? Les billets déjà vendus restent valables.', 'Remove {x} from sale? Tickets already sold stay valid.'],
  rel_aide: ['Dans l’ordre de vente. Le prix et les places des releases existantes se changent dans le tableau au-dessus.', 'In selling order. Change the price and seats of existing releases in the table above.'],
});

/** Releases d'un billet du catalogue : renommer, retirer, rétablir, ajouter (admin-ticket-config, action releases). */
function blocReleases(ticket, envoyer, annoncer, fini) {
  const code = id => !/^plus_/.test(id);
  let lignes = ticket.tiers.map(x => ({ id: x.id, nom: x.name, prix: code(x.id) ? null : x.defaultPrice / 100, places: code(x.id) ? null : x.defaultCapacity }));
  let retirees = [...(ticket.retirees || [])];
  const depart = new Set(lignes.map(l => l.id));
  const liste = el('ul', { class: 'ad-rel-liste' });
  const zoneRet = el('div', { class: 'ad-rel-ret' });
  const err = el('p', { class: 'ad-err', role: 'alert', 'data-rel-err': true });
  const base = String(ticket.id).replace(/[^a-z0-9_-]/gi, '');
  const dessiner = () => {
    liste.replaceChildren(...lignes.map((l, i) => {
      const id = `rel-${base}-${i}`;
      const nom = el('input', { id, 'data-rel-nom': true, value: l.nom, maxlength: 80, autocomplete: 'off' });
      nom.addEventListener('input', () => { l.nom = nom.value; err.textContent = ''; });
      const champs = [el('div', { class: 'ad-champ ad-rel-nom' }, el('label', { for: id, texte: t('rel_nom', { n: i + 1 }) }), nom)];
      if (l.prix !== null || !code(l.id || 'plus_')) {
        const prix = el('input', { id: id + '-p', 'data-rel-prix': true, type: 'number', min: 0, step: '0.01', inputmode: 'decimal', value: l.prix ?? '' });
        const places = el('input', { id: id + '-c', 'data-rel-places': true, type: 'number', min: 0, step: 1, inputmode: 'numeric', placeholder: t('rel_illimite'), value: l.places ?? '' });
        prix.addEventListener('input', () => { l.prix = prix.value; err.textContent = ''; });
        places.addEventListener('input', () => { l.places = places.value; err.textContent = ''; });
        champs.push(el('div', { class: 'ad-champ ad-rel-court' }, el('label', { for: id + '-p', texte: `${t('rel_prix')} (${String(ticket.currency || 'usd').toUpperCase()})` }), prix),
          el('div', { class: 'ad-champ ad-rel-court' }, el('label', { for: id + '-c', texte: t('rel_places') }), places));
      }
      const retirer = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-rel-retirer': true, 'aria-label': t('rel_retirer_x', { x: l.nom || t('rel_nouvelle') }), texte: t('rel_retirer'), onclick: () => {
        lignes = lignes.filter(x => x !== l);
        if (l.id && code(l.id) && depart.has(l.id)) retirees.push({ id: l.id, name: l.nom });
        dessiner();
      } });
      return el('li', { class: 'ad-rel-ligne', 'data-rel-ligne': l.id || 'nouvelle' }, ...champs, retirer);
    }));
    zoneRet.replaceChildren(...(retirees.length ? [el('span', { class: 'ad-meta', texte: t('rel_retirees') }), ...retirees.map(r => el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-rel-retablir': r.id, texte: t('rel_retablir', { x: r.name }), onclick: () => {
      retirees = retirees.filter(x => x !== r); lignes.push({ id: r.id, nom: r.name, prix: null, places: null }); dessiner();
    } }))] : []));
  };
  const ajouter = el('button', { type: 'button', class: 'ad-bt', 'data-rel-ajouter': true, texte: t('rel_ajouter'), onclick: () => {
    lignes.push({ id: null, nom: '', prix: '', places: '' }); dessiner(); liste.querySelector('li:last-child [data-rel-nom]')?.focus();
  } });
  const enr = el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-rel-enregistrer': true, texte: t('rel_enregistrer'), onclick: async () => {
    if (!lignes.length) { err.textContent = t('rel_err_vide'); return; }
    const releases = [];
    for (const [i, l] of lignes.entries()) {
      const champ = sel => liste.querySelectorAll('li')[i]?.querySelector(sel);
      const nom = String(l.nom || '').trim();
      if (!nom) { err.textContent = t('rel_err_nom'); champ('[data-rel-nom]')?.focus(); return; }
      if (l.id && code(l.id)) { releases.push({ id: l.id, nom }); continue; }
      const prix = Math.round(Number(l.prix) * 100);
      if (l.prix === '' || l.prix === null || !Number.isFinite(prix) || prix < 0) { err.textContent = t('rel_err_prix'); champ('[data-rel-prix]')?.focus(); return; }
      const places = l.places === '' || l.places === null ? null : Number(l.places);
      if (places !== null && (!Number.isInteger(places) || places < 0)) { err.textContent = t('rel_err_places'); champ('[data-rel-places]')?.focus(); return; }
      releases.push({ ...(l.id ? { id: l.id } : {}), nom, prix, capacite: places });
    }
    const parties = [...depart].filter(id => !lignes.some(l => l.id === id));
    if (parties.length && !confirm(t('rel_confirmer', { x: parties.map(id => ticket.tiers.find(x => x.id === id)?.name || id).join(', ') }))) return;
    err.textContent = ''; enr.disabled = true;
    try { await envoyer({ action: 'releases', ticketId: ticket.id, releases }); annoncer(t('rel_ok', { x: ticket.name }), { ton: 'ok' }); fini(); } catch (e) { err.textContent = refus(e); } finally { enr.disabled = false; }
  } });
  dessiner();
  return el('details', { class: 'ad-rel', 'data-releases': ticket.id }, el('summary', { texte: t('rel_titre') }),
    el('p', { class: 'ad-aide', texte: t('rel_aide') }), liste, zoneRet, el('div', { class: 'ad-actions' }, ajouter, enr), err);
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
      el('tbody', {}, ...ticket.tiers.map(tier => lignePalier(ticket, tier, config, annoncer))))), blocLieu(ticket),
    ticket.catalogue ? blocReleases(ticket, config, annoncer, () => rouvrir()) : null));
  /* soirées rangées sous leur destination ; chaque soirée garde son propre réglage, plusieurs se changent en une fois */
  const arbre = cfg ? arbreBillets({
    tickets: cfg.tickets || [], rangement: site?.rangement || {}, destinations: site?.destinations || [], cherche, annoncer,
    blocs: new Map((cfg.tickets || []).map((tk, i) => [tk.id, blocs[i]])),
    envoyerPrix: config, envoyerLieu: corps => ctx.fonction('admin-event-content', { methode: 'POST', corps }),
    ajouter: dest => {
      const b = main.querySelector('[data-liste-ajout="billets"]');
      if (!b) return;
      b.click();
      const champ = document.activeElement;
      if (champ?.matches('input') && !champ.value) { champ.value = `site_${String(dest).replace(/[^a-z0-9_]/g, '_')}_`; champ.dispatchEvent(new Event('input', { bubbles: true })); }
      champ?.scrollIntoView({ block: 'center' });
    },
    fini: () => rouvrir(),
  }) : null;
  const section1 = el('section', { class: 'ad-section', id: 'sec-1' }, el('h2', { texte: t('bi_prix_titre') }), el('p', { class: 'ad-aide', texte: t('bi_prix_aide') }),
    cfg ? el('div', {}, el('div', { class: 'ad-champ' }, el('label', { for: 'bi-cherche', texte: t('bi_cherche') }), cherche), arbre) : el('p', { class: 'ad-note', texte: t('err_base') }));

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
  remplir(main, el('h1', { texte: t('bi_titre') }), el('p', { class: 'ad-sous', texte: t('bi_intro') }), section1, section3, section2, bouton ? el('div', { class: 'ad-barre' }, bouton) : null);
  if (reprise) annoncer(t('reprise_dispo'), { ton: 'erreur', action: { texte: t('reprise_restaurer'), faire: () => {
    reprises.oublier('billets');
    rouvrir({ restaurer: reprise }).then(() => annoncer(t('reprise_ok'), { ton: 'ok' }));
  } } });
}
