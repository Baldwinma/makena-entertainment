// Écran « Billetterie » : une destination par onglet, les places restantes en grand, un escalier de prix par billet.
// Lit admin-ticket-config, admin-settings, admin-event-content et admin-site (billets, paiement_fois) ; l'écran ne se
// recharge jamais : après un enregistrement, les chiffres et les marches glissent vers les nouvelles valeurs.
import { el, remplir, squelette } from './dom.js';
import { t, etendre } from './i18n.js';
import { echanger, onglets, reordonner, tete } from './mouvement.js';
import { couleurDe, nombre } from './ventes-pieces.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { champ, icone, pied, segments } from './billets-pieces.js';
import { rangerBillets } from './billets-arbre.js';
import { lireBillet } from './billets-calc.js';
import { vueListe, visibles, correspond } from './billets-liste.js';
import { ouvrirFiche } from './billets-fiche.js';
import { ouvrirMasse } from './billets-masse.js';
import { ouvrirAjout } from './billets-ajout.js';
import { billetsSite } from './billets-site.js';
import { finDe } from './billets-fin-calc.js';
import { jourAuLieu } from './billets-fin.js';
import { ligneDelai } from './billets-delai.js';
import { montrer } from './ouverture.js';

etendre({
  bl_titre: ['Billetterie', 'Tickets'], bl_dests: ['Destinations', 'Destinations'], bl_archives: ['Archivés', 'Archived'], bl_voyages: ['Voyages', 'Trips'], bl_ajouter: ['Ajouter un billet', 'Add a ticket'],
  bl_filtrer: ['Filtrer', 'Filter'], bl_filtrer_n: ['Filtrer, {n} actifs', 'Filter, {n} active'], bl_retirer_f: ['Retirer le filtre {x}', 'Remove filter {x}'], bl_type: ['Type', 'Type'], bl_tout: ['Tout', 'All'], bl_t_soirees: ['Soirées', 'Events'], bl_t_pass: ['Pass', 'Passes'],
  bl_voir_n: ['Voir {n} billets', 'See {n} tickets'], bl_voir_1: ['Voir 1 billet', 'See 1 ticket'], bl_tout_effacer: ['Tout effacer', 'Clear all'],
  bl_b_tout: ['Tout', 'All'], bl_b_aucun: ['Aucun', 'None'], bl_b_touchez: ['Touchez des billets', 'Tap tickets'], bl_b_n: ['{n} choisis', '{n} selected'], bl_b_1: ['1 choisi', '1 selected'], bl_modifier: ['Modifier', 'Change'], bl_reessayer: ['Réessayer', 'Try again'],
});

const VOYAGE = /^afriskii/; /* billets de voyage du catalogue : violet, comme dans Ventes */

export async function afficherBillets(main, outils) {
  const { api, annoncer, signaler, surChangement, actif = () => true, reprises = null, restaurer = null } = outils;
  main.className = 'mka-main';
  remplir(main, el('div', { class: 'vz' }, tete(t('bl_titre')), squelette(t('chargement'))));
  /* fonctions existantes : appel commun (session expirée gérée, refus du serveur lisible dans e.corps.error) */
  const poster = nom => corps => outils.fonction(nom, corps ? { methode: 'POST', corps } : {});
  const config = poster('admin-ticket-config'), reglages = poster('admin-settings'), contenus = poster('admin-event-content');
  /* fois : paiement en plusieurs fois, réglage du propriétaire (refusé aux autres rôles : pas de ligne) */
  const [cfg, site, regl, lieux, fois, fins] = await Promise.all([config().catch(() => null), api('?action=billets').catch(e => { signaler(e); return null; }), reglages().catch(() => null), contenus().catch(() => null), api('?action=reglage&nom=paiement_fois').catch(() => null), api('?action=reglage&nom=fin_releases').catch(() => null)]);
  if (!actif()) return;
  const relireTout = () => afficherBillets(main, { ...outils, restaurer: null });

  const auj = new Date().toISOString().slice(0, 10), etat = { onglet: '', q: '', type: '', etat: '', choisir: false, choisis: new Set() };
  let tickets = [], lus = new Map(), groupes = [], range = site || {}, fiche = null, barre = null;
  const sales = { fiche: false, site: false }, salir = cle => oui => { sales[cle] = oui; surChangement(sales.fiche || sales.site); };
  const dates = new Map();
  function classer(c) {
    tickets = c?.tickets || tickets;
    lus = new Map(tickets.map(tk => [tk.id, lireBillet(tk, auj)]));
    groupes = rangerBillets(tickets, range.rangement, range.destinations);
  }
  classer(cfg);

  const ctx = {
    etat, auj, aujDe: id => jourAuLieu(ctx.lieux.get(id)?.defaultLocation), api, annoncer, signaler, actif, config, enregistrerLieu: contenus,
    lieux: new Map((lieux?.events || []).map(e => [e.id, e])), tickets: () => tickets, tk: id => tickets.find(x => x.id === id), lu: id => lus.get(id),
    destDe: id => { const g = groupes.find(x => x.tickets.some(tk => tk.id === id)); return g && { id: g.id, titre: g.titre, chemin: ctx.pageDe(g.id)?.chemin }; },
    pageDe: d => (range.destinations || []).find(x => x.id === d), destinations: () => range.destinations || [],
    couleurDest: d => couleurDe(range.destinations, d), couleur: id => (VOYAGE.test(id) ? 'var(--vz-vi)' : couleurDe(range.destinations, ctx.destDe(id)?.id)),
    billets: o => (o === 'archives' ? [...lus.values()].filter(b => b.etat === 'passe') : (groupes.find(g => (g.id || 'autres') === o)?.tickets || []).map(tk => lus.get(tk.id)).filter(b => b.etat !== 'passe')),
    onglets: () => [...groupes.map(g => ({ cle: g.id || 'autres', nom: !g.id && ctx.billets('autres').every(b => VOYAGE.test(b.id)) ? t('bl_voyages') : g.titre })).filter(o => ctx.billets(o.cle).length), ...(ctx.billets('archives').length ? [{ cle: 'archives', nom: t('bl_archives') }] : [])],
    modeles: () => [...lus.values()].filter(b => b.phases.length).sort((a, b) => (a.etat === 'passe') - (b.etat === 'passe')), dejaRange: d => tickets.find(tk => range.rangement?.[tk.id] === d)?.id,
    ouvrir: id => { fiche = ouvrirFiche({ ...ctx, salir: salir('fiche') }, id); }, ferme: id => { fiche = null; main.querySelector(`[data-bp-modifier="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); },
    allerOnglet: o => { barre.choisir(o); aller(o, 0); }, filtrer, cocher, basculerChoix, finChoix: () => { etat.choisir = false; etat.choisis.clear(); }, redessiner: () => maj(), recharger, dateOuverture,
    fois: fois && { regles: fois.contenu?.regles || [], enregistrer: async regles => { fois.version = (await api('', { action: 'reglage', nom: 'paiement_fois', contenu: { regles }, version: fois.version ?? null })).version; ctx.fois.regles = regles; } },
    /* fins : dates limites des releases (même droit que paiement_fois) ; de() : dernier jour d'une phase */
    fins: fins?.contenu?.communs && { contenu: fins.contenu, enregistrer: async contenu => { fins.version = (await api('', { action: 'reglage', nom: 'fin_releases', contenu, version: fins.version ?? null })).version; ctx.fins.contenu = contenu; }, de: (b, p) => finDe(ctx.fins.contenu, ctx.destDe(b.id)?.id, b.id, p) },
    site: { actif: () => null, ids: () => new Set() },
  };
  const blocSite = site ? billetsSite(site, { api, annoncer, signaler, reprises, salir: salir('site'), recharger, relireTout, rangement: r => { range = r; } }, restaurer) : null;
  if (blocSite) ctx.site = blocSite;

  /* après un enregistrement : mêmes lectures, sans squelette ; un échec garde ce qui est à l'écran */
  /* pages du site gardées en cache : vidées une fois par enregistrement (Netlify en refuse trop à la suite : un second essai) */
  const viderSite = () => api('', { action: 'vider-cache' }).then(r => r?.purge !== false, () => false);
  async function recharger() {
    viderSite().then(ok => { if (!ok) setTimeout(viderSite, 6000); });
    const [c, l] = await Promise.all([config().catch(e => { signaler(e); return null; }), contenus().catch(() => null)]);
    if (!actif()) return;
    if (l) { ctx.lieux.clear(); for (const e of l.events || []) ctx.lieux.set(e.id, e); }
    classer(c);
    if (!ctx.onglets().some(o => o.cle === etat.onglet)) etat.onglet = ctx.onglets()[0]?.cle || '';
    poserOnglets(); maj(); fiche?.actualiser();
  }
  /** Date d'ouverture écrite dans la page de la destination, lue une fois. */
  function dateOuverture(d) {
    if (!dates.has(d)) dates.set(d, api('?action=page&id=' + encodeURIComponent(d)).then(r => (/^\d{4}-\d{2}-\d{2}$/.test(r.contenu?.ouverture || '') ? r.contenu.ouverture : ''), () => ''));
    return dates.get(d);
  }

  const zone = el('div', { class: 'vz-vue', id: 'bl-vue', role: 'tabpanel', tabindex: '-1' }), zoneOnglets = el('div', { class: 'bl-onglets' }), actifs = el('div', { class: 'vz-actifs' });
  const compte = el('b', { hidden: true, 'aria-hidden': 'true' }), btFiltre = el('button', { type: 'button', class: 'vz-rond', 'data-bi-filtrer': true, onclick: ouvrirFiltres }, icone('filtre'), compte);
  const btAjout = site ? el('button', { type: 'button', class: 'vz-rond', 'data-bp-ajouter': true, 'aria-label': t('bl_ajouter'), title: t('bl_ajouter'), onclick: () => ouvrirAjout({ ...ctx, salir: salir('fiche') }) }, icone('ajout')) : null;
  const bTout = el('button', { type: 'button', class: 'vz-lien', 'data-ba-tout': true, onclick: () => { const l = visibles(ctx), tous = l.every(b => etat.choisis.has(b.id)); for (const b of l) etat.choisis[tous ? 'delete' : 'add'](b.id); maj(); } });
  const bCompte = el('span', { role: 'status' }), bModifier = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-ba-ouvrir': true, texte: t('bl_modifier'), onclick: () => ouvrirMasse(ctx, [...etat.choisis].map(id => lus.get(id)).filter(Boolean)) });
  const selection = el('div', { class: 'bl-barre', 'data-ba-barre': true, hidden: true }, bTout, bCompte, bModifier);

  function maj() {
    remplir(zone, ...vueListe(ctx));
    const l = [['q', etat.q], ['type', etat.type && t(etat.type === 'pass' ? 'bl_t_pass' : 'bl_t_soirees')]].filter(x => x[1]), n = etat.choisis.size, v = visibles(ctx);
    montrer(actifs, l.length > 0); compte.hidden = !l.length; compte.textContent = l.length;
    btFiltre.setAttribute('aria-label', l.length ? t('bl_filtrer_n', { n: l.length }) : t('bl_filtrer'));
    remplir(actifs, ...l.map(([cle, nom]) => el('button', { type: 'button', 'data-bi-oter': cle, 'aria-label': t('bl_retirer_f', { x: nom }), onclick: () => { filtrer({ [cle]: '' }); btFiltre.focus(); } }, nom, el('span', { 'aria-hidden': 'true', texte: '×' }))));
    montrer(selection, etat.choisir); bModifier.disabled = !n;
    bCompte.textContent = !n ? t('bl_b_touchez') : n === 1 ? t('bl_b_1') : t('bl_b_n', { n }); bTout.textContent = t(v.length && v.every(b => etat.choisis.has(b.id)) ? 'bl_b_aucun' : 'bl_b_tout');
  }
  /* redessine en gardant le bouton touché ; les lignes glissent à leur nouvelle place */
  function refaire(garder) { reordonner(zone, maj); if (garder) zone.querySelector(garder)?.focus({ preventScroll: true }); }
  function filtrer(x) { Object.assign(etat, x); refaire('etat' in x && etat.etat ? `[data-bi-etat="${etat.etat}"]` : null); }
  function cocher(id) { etat.choisis[etat.choisis.has(id) ? 'delete' : 'add'](id); maj(); zone.querySelector(`[data-ba-choisir="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); }
  function basculerChoix() { etat.choisir = !etat.choisir; etat.choisis.clear(); maj(); zone.querySelector('[data-bi-choisir]')?.focus({ preventScroll: true }); }
  function aller(o, sens) { etat.onglet = o; etat.etat = ''; maj(); echanger(zone, sens, ...zone.childNodes); if (zoneOnglets.getBoundingClientRect().top < 0) zoneOnglets.scrollIntoView({ block: 'start' }); }
  let connus = '';
  function poserOnglets() {
    const l = ctx.onglets(), cle = JSON.stringify(l);
    if (cle === connus) return barre?.choisir(etat.onglet);
    connus = cle; zoneOnglets.hidden = l.length < 2;
    remplir(zoneOnglets, barre = onglets({ liste: l, actif: etat.onglet, titre: t('bl_dests'), panneau: 'bl-vue', attr: 'data-bp-onglet', surChoix: aller }));
  }
  function ouvrirFiltres() {
    const voir = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-bi-voir': true, onclick: fermerPanneau });
    const dire = () => { const n = ctx.billets(etat.onglet).filter(b => correspond(b, etat)).length; voir.textContent = n === 1 ? t('bl_voir_1') : t('bl_voir_n', { n: nombre(n) }); };
    const q = el('input', { id: 'bi-cherche', class: 'vz-cherche', type: 'search', enterkeyhint: 'search', autocomplete: 'off', value: etat.q, placeholder: t('bi_cherche_aide') });
    q.addEventListener('input', () => { filtrer({ q: q.value.trim() }); dire(); }); q.addEventListener('keydown', e => { if (e.key === 'Enter') fermerPanneau(); });
    const type = segments({ liste: [['', t('bl_tout')], ['soiree', t('bl_t_soirees')], ['pass', t('bl_t_pass')]], actif: etat.type, nom: t('bl_type'), attr: 'data-bi-type', surChoix: v => { filtrer({ type: v }); dire(); } });
    ouvrirPanneau({ titre: t('bl_filtrer'), sous: ctx.onglets().find(o => o.cle === etat.onglet)?.nom, cle: 'filtres', surFermeture: () => btFiltre.focus() }, champ(t('bi_cherche'), q), el('div', { class: 'bl-ch' }, el('span', { class: 'bl-lib', texte: t('bl_type') }), type),
      pied(el('div', { class: 'bl-cote' }, el('button', { type: 'button', class: 'vz-bt', texte: t('bl_tout_effacer'), onclick: () => { filtrer({ q: '', type: '', etat: '' }); q.value = ''; type.choisir(''); dire(); } }), voir)));
    dire();
  }

  etat.onglet = ctx.onglets()[0]?.cle || '';
  const bas = el('section', { class: 'vz-sec bl-lignes' }, regl ? ligneDelai(regl, { enregistrer: reglages, annoncer }) : null, blocSite?.noeud);
  remplir(main, el('div', { class: 'vz bl', id: 'sec-1' }, tete(t('bl_titre'), btAjout, cfg ? btFiltre : null), zoneOnglets, actifs,
    cfg ? zone : el('section', { class: 'vz-sec' }, el('p', { class: 'mka-err', role: 'alert', texte: t('err_base') }), el('button', { type: 'button', class: 'vz-bt', texte: t('bl_reessayer'), onclick: relireTout })), bas, selection));
  if (cfg) { poserOnglets(); maj(); } else actifs.hidden = true;
  const reprise = restaurer || !site ? null : reprises?.lire('billets');
  if (reprise) annoncer(t('reprise_dispo'), { ton: 'erreur', action: { texte: t('reprise_restaurer'), faire: () => {
    reprises.oublier('billets');
    afficherBillets(main, { ...outils, restaurer: reprise }).then(() => annoncer(t('reprise_ok'), { ton: 'ok' }));
  } } });
}
