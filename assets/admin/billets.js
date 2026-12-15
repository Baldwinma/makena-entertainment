// Écran « Billets et prix » : prix et places par palier (fonction existante admin-ticket-config, table ticket_config_overrides)
// puis billets ajoutés dans l'admin (site:billets), édités avec le formulaire généré par le schéma.
import { remplir } from './dom.js';
import { t, etendre } from './i18n.js';
import { creerFormulaire } from './formulaire.js';
import { ecranBillets } from './billets-vues.js';
import { blocFois, pastilleFois } from './billets-fois.js';
import { etatBillet } from './billets-cartes-calc.js';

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

etendre({
  rel_nom_de: ['Nom de {x}', '{x} name'], rel_retirer: ['Retirer', 'Remove'], rel_retirer_x: ['Retirer {x}', 'Remove {x}'],
  rel_retirees: ['Retirées :', 'Removed:'], rel_retablir: ['Rétablir {x}', 'Restore {x}'], rel_ajouter: ['+ Ajouter une release', '+ Add a release'],
  rel_nouvelle: ['Nouvelle release', 'New release'], rel_annuler: ['Annuler', 'Cancel'], rel_ok: ['Releases de {x} enregistrées.', '{x} releases saved.'],
  rel_err_nom: ['Donnez un nom à la release.', 'Give the release a name.'],
  bi_vendues: ['Vendues', 'Sold'], bi_r_epuisee: ['Épuisée', 'Sold out'], bi_r_cours: ['En cours', 'Current'], bi_r_avenir: ['À venir', 'Upcoming'], bi_r_inconnu: ['—', '—'],
  rel_confirmer: ['Retirer {x} de la vente ? Les billets déjà vendus restent valables.', 'Remove {x} from sale? Tickets already sold stay valid.'],
});

/* Releases d'un billet du catalogue (admin-ticket-config, action releases) : la liste complète à envoyer.
   Release d'origine : { id, nom } ; release ajoutée (plus_N) : { id, nom, prix, capacite } (prix en centimes). */
const duCode = id => !/^plus_/.test(id);
const releasesDe = ticket => ticket.tiers.map(x => (duCode(x.id) ? { id: x.id, nom: x.name } : { id: x.id, nom: x.name, prix: x.defaultPrice, capacite: x.defaultCapacity ?? null }));

/** Lit et vérifie prix + places d'une ligne ; null (erreur affichée) si invalide. */
function lirePrix(prix, places, err) {
  const c = Math.round(Number(prix.value) * 100);
  const cap = places.value === '' ? null : Number(places.value);
  if (prix.value === '' || !Number.isFinite(c) || c < 0) { err.textContent = t('bi_prix_err'); prix.focus(); return null; }
  if (cap !== null && (!Number.isInteger(cap) || cap < 0)) { err.textContent = t('bi_places_err'); places.focus(); return null; }
  return { c, cap };
}

/** Cellule « Vendues » : nombre vendu et état de la release (épuisée, en cours, à venir). */
function celluleVendues(tier) {
  const etat = tier.epuisee ? 'epuisee' : tier.active ? 'cours' : 'avenir';
  return el('td', { class: 'ad-rel-vendues', 'data-vendues': true },
    el('span', { class: 'ad-cache', texte: t('bi_vendues') }),
    el('span', { class: 'ad-rel-n', texte: tier.vendues == null ? t('bi_r_inconnu') : String(tier.vendues) }),
    tier.vendues == null ? null : el('span', { class: 'ad-rel-etat', 'data-etat': etat, texte: t('bi_r_' + etat) }));
}

/** Une ligne du tableau : nom (billet du catalogue), prix, places, Enregistrer et Retirer. `rel` = { envoyerReleases } ou null. */
function lignePalier(ticket, tier, envoyer, annoncer, rel) {
  const id = `${ticket.id}-${tier.id}`;
  const prix = el('input', { id: 'px-' + id, 'data-prix': true, type: 'number', min: 0, step: '0.01', inputmode: 'decimal', value: String(Number((tier.effectivePrice / 100).toFixed(2))) }); /* 20 plutôt que 20.00 : tient dans la ligne */
  const places = el('input', { id: 'pl-' + id, 'data-capacite': true, type: 'number', min: 0, step: 1, inputmode: 'numeric', placeholder: t('bi_illimite'), value: tier.effectiveCapacity ?? '' });
  const err = el('p', { class: 'ad-err', id: 'err-' + id, role: 'alert' });
  const nom = rel ? el('input', { id: 'nm-' + id, class: 'ad-rel-champ', 'data-rel-nom': true, value: tier.name, maxlength: 80, autocomplete: 'off' }) : null;
  const bouton = el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-rel-ok', 'data-enregistrer': true, 'aria-label': `${t('bi_enregistrer')} ${tier.name}`, title: t('bi_enregistrer'), onclick: async () => {
    const n = nom ? nom.value.trim() : tier.name;
    if (!n) { err.textContent = t('rel_err_nom'); nom.focus(); return; }
    const v = lirePrix(prix, places, err);
    if (!v) return;
    err.textContent = ''; bouton.disabled = true;
    try {
      if (n !== tier.name) await rel.envoyerReleases(releasesDe(ticket).map(r => (r.id === tier.id ? { ...r, nom: n } : r)), false);
      await envoyer({ ticketId: ticket.id, tierId: tier.id, priceCents: v.c, capacity: v.cap });
      annoncer(t('bi_ok', { n: `${ticket.name} · ${n}` }), { ton: 'ok' });
      if (n !== tier.name) rel.fini();
    } catch (e) { err.textContent = refus(e); } finally { bouton.disabled = false; }
  } }, el('span', { class: 'ad-rel-txt', texte: t('bi_enregistrer') }), el('span', { class: 'ad-rel-ico', 'aria-hidden': 'true', texte: '✓' }));
  const retirer = rel && ticket.tiers.length > 1 ? el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-bt--danger', 'data-rel-retirer': true, 'aria-label': t('rel_retirer_x', { x: tier.name }), title: t('rel_retirer_x', { x: tier.name }), texte: '×', onclick: async () => {
    if (!confirm(t('rel_confirmer', { x: tier.name }))) return;
    retirer.disabled = true;
    try { await rel.envoyerReleases(releasesDe(ticket).filter(r => r.id !== tier.id)); } catch (e) { err.textContent = refus(e); } finally { retirer.disabled = false; }
  } }) : null;
  for (const i of [nom, prix, places]) i?.addEventListener('input', () => { err.textContent = ''; });
  /* Téléphone : le nom s'affiche en entier (texte réduit) ; un toucher ouvre le champ pour le renommer. */
  const voir = nom ? el('button', { type: 'button', class: 'ad-rel-nomvu', 'data-rel-nom-voir': true, title: tier.name, 'aria-label': t('rel_nom_de', { x: tier.name }), texte: tier.name, onclick: () => {
    voir.closest('tr').classList.add('ad-rel-edite'); nom.focus(); nom.select();
  } }) : null;
  nom?.addEventListener('input', () => { voir.textContent = nom.value || tier.name; });
  nom?.addEventListener('blur', () => { if (nom.value.trim() === tier.name) nom.closest('tr')?.classList.remove('ad-rel-edite'); });
  const sous = el('span', { class: 'ad-cache', texte: `${t('bi_origine')} ${montant(tier.defaultPrice, ticket.currency)} · ${tier.defaultCapacity ?? '∞'}` });
  return el('tr', { 'data-palier': `${ticket.id}:${tier.id}` },
    el('th', { scope: 'row' }, nom ? [el('label', { class: 'ad-cache', for: nom.id, texte: t('rel_nom_de', { x: tier.name }) }), nom, voir] : tier.name, sous),
    el('td', {}, el('label', { class: 'ad-cache', for: 'px-' + id, texte: `${t('bi_prix')} ${tier.name}` }), prix),
    el('td', {}, el('label', { class: 'ad-cache', for: 'pl-' + id, texte: `${t('bi_places')} ${tier.name}` }), places),
    'vendues' in tier ? celluleVendues(tier) : null,
    el('td', {}, el('div', { class: 'ad-rel-actions' }, bouton, retirer), err));
}

/** Nouvelle release : une ligne vide ajoutée au bas du tableau. */
function ligneNouvelle(ticket, rel, annuler, avecVendues) {
  const id = `${ticket.id}-nouvelle`;
  const nom = el('input', { id: 'nm-' + id, class: 'ad-rel-champ', 'data-rel-nom': true, maxlength: 80, autocomplete: 'off', placeholder: t('rel_nouvelle') });
  const prix = el('input', { id: 'px-' + id, 'data-prix': true, type: 'number', min: 0, step: '0.01', inputmode: 'decimal' });
  const places = el('input', { id: 'pl-' + id, 'data-capacite': true, type: 'number', min: 0, step: 1, inputmode: 'numeric', placeholder: t('bi_illimite') });
  const err = el('p', { class: 'ad-err', role: 'alert' });
  const bouton = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-enregistrer': true, texte: t('bi_enregistrer'), onclick: async () => {
    const n = nom.value.trim();
    if (!n) { err.textContent = t('rel_err_nom'); nom.focus(); return; }
    const v = lirePrix(prix, places, err);
    if (!v) return;
    err.textContent = ''; bouton.disabled = true;
    try { await rel.envoyerReleases([...releasesDe(ticket), { nom: n, prix: v.c, capacite: v.cap }]); } catch (e) { err.textContent = refus(e); } finally { bouton.disabled = false; }
  } });
  const annul = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', texte: t('rel_annuler'), onclick: annuler });
  for (const i of [nom, prix, places]) i.addEventListener('input', () => { err.textContent = ''; });
  return el('tr', { 'data-rel-nouvelle': true },
    el('th', { scope: 'row' }, el('label', { class: 'ad-cache', for: nom.id, texte: t('rel_nouvelle') }), nom),
    el('td', {}, el('label', { class: 'ad-cache', for: prix.id, texte: t('bi_prix') }), prix),
    el('td', {}, el('label', { class: 'ad-cache', for: places.id, texte: t('bi_places') }), places),
    avecVendues ? el('td', { class: 'ad-rel-vendues' }) : null,
    el('td', {}, el('div', { class: 'ad-rel-actions' }, bouton, annul), err));
}

/** Tableau des releases d'un billet ; pour un billet du catalogue, ajouter et rétablir sont sous le tableau. */
function tableauPaliers(ticket, envoyer, annoncer, fini) {
  const rel = ticket.catalogue ? {
    fini,
    envoyerReleases: async (releases, recharger = true) => {
      await envoyer({ action: 'releases', ticketId: ticket.id, releases });
      if (recharger) { annoncer(t('rel_ok', { x: ticket.name }), { ton: 'ok' }); fini(); }
    },
  } : null;
  const avecVendues = ticket.tiers.some(x => 'vendues' in x);
  const corps = el('tbody', {}, ...ticket.tiers.map(tier => lignePalier(ticket, tier, envoyer, annoncer, rel)));
  const table = el('table', { class: 'ad-table ad-table--paliers' + (avecVendues ? ' ad-table--vendues' : '') },
    el('thead', {}, el('tr', {}, ...['bi_palier', 'bi_prix', 'bi_places', ...(avecVendues ? ['bi_vendues'] : []), 'bi_action'].map(k => el('th', { scope: 'col', texte: t(k) })))), corps);
  if (!rel) return el('div', { class: 'ad-cadre' }, table);
  const ajouter = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-rel-ajouter': ticket.id, texte: t('rel_ajouter'), onclick: () => {
    const l = ligneNouvelle(ticket, rel, () => { l.remove(); ajouter.hidden = false; ajouter.focus(); }, avecVendues);
    corps.append(l); ajouter.hidden = true; l.querySelector('[data-rel-nom]').focus();
  } });
  const retirees = (ticket.retirees || []).map(r => el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-rel-retablir': r.id, texte: t('rel_retablir', { x: r.name }), onclick: async e => {
    e.currentTarget.disabled = true;
    try { await rel.envoyerReleases([...releasesDe(ticket), { id: r.id, nom: r.name }]); } catch (er) { const m = refus(er); if (m) annoncer(m, { ton: 'erreur' }); e.target.disabled = false; }
  } }));
  return el('div', { class: 'ad-cadre' }, table,
    el('div', { class: 'ad-rel-pied' }, ajouter, ...(retirees.length ? [el('span', { class: 'ad-meta', texte: t('rel_retirees') }), ...retirees] : [])));
}

export async function afficherBillets(main, ctx) {
  const { api, annoncer, signaler, surChangement, actif = () => true, reprises = null, restaurer = null, soiree: restaurerSoiree = null } = ctx;
  const rouvrir = (o = {}) => afficherBillets(main, { ...ctx, restaurer: null, soiree: null, ...o });
  main.className = 'ad-main ad-main--billets';
  remplir(main, el('h1', { texte: t('bi_titre') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  /* fonctions existantes : appel commun (session expirée gérée, refus du serveur lisible dans e.corps.error) */
  const config = corps => ctx.fonction('admin-ticket-config', corps ? { methode: 'POST', corps } : {});
  const reglages = corps => ctx.fonction('admin-settings', corps ? { methode: 'POST', corps } : {});
  /* fois : paiement en plusieurs fois, réglage du propriétaire (refusé aux autres rôles : pas de bloc) */
  const [cfg, site, regl, contenus, fois] = await Promise.all([config().catch(() => null), api('?action=billets').catch(e => { signaler(e); return null; }), reglages().catch(() => null), ctx.fonction('admin-event-content').catch(() => null), api('?action=reglage&nom=paiement_fois').catch(() => null)]);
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
  /* cartes par soirée ; clic : liste des soirées + panneau d'édition (releases, lieu). Après un enregistrement, la soirée reste ouverte. */
  let ouverte = restaurerSoiree;
  const ajouterBillet = dest => {
    ecran?.cartes();
    const b = main.querySelector('[data-liste-ajout="billets"]');
    if (!b) return;
    b.click();
    const champ = document.activeElement;
    if (dest && champ?.matches('input') && !champ.value) { champ.value = `site_${String(dest).replace(/[^a-z0-9_]/g, '_')}_`; champ.dispatchEvent(new Event('input', { bubbles: true })); }
    champ?.scrollIntoView({ block: 'center' });
  };
  let ecran = null;
  const section1 = el('div', { class: 'ad-bp-zone', id: 'sec-1' }, cfg ? null : el('p', { class: 'ad-note', texte: t('err_base') }));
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
  /* paiement en plusieurs fois (bloc sous les releases et le lieu) */
  const reglesFois = fois?.contenu?.regles || [];
  let versionFois = fois?.version ?? null;
  const blocPaiement = ticket => (fois ? blocFois({
    ticket, regles: reglesFois, tickets: cfg?.tickets || [], prix: etatBillet(ticket, new Date().toISOString().slice(0, 10)).prix,
    enregistrer: async regles => { const r = await api('', { action: 'reglage', nom: 'paiement_fois', contenu: { regles }, version: versionFois }); versionFois = r.version; },
    annoncer, fini: () => rouvrir({ soiree: ticket.id }),
  }) : null);
  const barre = bouton ? el('div', { class: 'ad-barre' }, bouton) : null;
  if (cfg) {
    ecran = ecranBillets({
      tickets: cfg.tickets || [], rangement: site?.rangement || {}, destinations: site?.destinations || [], cherche, annoncer, ouvert: ouverte,
      panneau: ticket => el('div', { class: 'ad-bp-corps' }, tableauPaliers(ticket, config, annoncer, () => rouvrir({ soiree: ticket.id })), blocLieu(ticket), blocPaiement(ticket)),
      marque: tk => pastilleFois(reglesFois.find(r => r.billet === tk.id)),
      envoyerPrix: config, envoyerLieu: corps => ctx.fonction('admin-event-content', { methode: 'POST', corps }),
      ajouter: ajouterBillet, fini: () => rouvrir(),
      apres: [section3, section2, barre].filter(Boolean),
      avecVue: v => { ouverte = null; nouveau.hidden = v !== 'cartes'; },
    });
    section1.append(ecran);
  }
  const nouveau = el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-bp-ajouter': true, hidden: !site, onclick: () => ajouterBillet('') }, '+ ' + t('ba_ajout'));
  remplir(main, el('div', { class: 'ad-bp-entete' }, el('div', {}, el('h1', { texte: t('bi_titre') }), el('p', { class: 'ad-sous', texte: t('bi_intro') })), nouveau),
    section1, ...(cfg ? [] : [section3, section2, barre]));
  if (reprise) annoncer(t('reprise_dispo'), { ton: 'erreur', action: { texte: t('reprise_restaurer'), faire: () => {
    reprises.oublier('billets');
    rouvrir({ restaurer: reprise }).then(() => annoncer(t('reprise_ok'), { ton: 'ok' }));
  } } });
}
