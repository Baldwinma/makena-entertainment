// Page Ventes, vue Commandes : une recherche, trois chiffres, la liste (25 par page), des filtres et un tri repliés.
// Une commande touchée s'ouvre dans le panneau : billets, soirées choisies, scans, paiement, remboursement.
import { t, etendre } from './i18n.js';
import { el, remplir, telechargerCsv, pourChercher } from './dom.js';
import { filtrerCommandes, paiementsRestants, statutDe, scanDe } from './ventes-dash-calc.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { argent, argentRond, nombre, jourMois, jourHeure, rang, vide, deux } from './ventes-pieces.js';

etendre({
  vo_personnes: ['{n} pers.', '{n} ppl'], /* aussi pour les réservations de voyages.js */
  vc_chercher: ['Chercher une commande', 'Find an order'], vc_chercher_ex: ['Nom, e-mail, soirée, code, numéro', 'Name, email, event, code, number'],
  vc_filtres: ['Trier et filtrer', 'Sort and filter'], vc_filtres_n: ['Trier et filtrer ({n})', 'Sort and filter ({n})'], vc_groupe: ['Filtrer les commandes', 'Filter orders'],
  vc_trier: ['Trier par', 'Sort by'], vc_t_date_desc: ['Plus récentes', 'Newest'], vc_t_date_asc: ['Plus anciennes', 'Oldest'], vc_t_montant_desc: ['Plus gros montant', 'Highest amount'], vc_t_montant_asc: ['Plus petit montant', 'Lowest amount'], vc_t_nom_asc: ['Nom, de A à Z', 'Name, A to Z'],
  vc_release: ['Phase', 'Phase'], vc_code: ['Code', 'Code'], vc_statut: ['Statut', 'Status'], vc_scan: ['Entrée', 'Entry'],
  vc_toutes: ['Toutes', 'All'], vc_tous: ['Tous', 'All'], vc_sans_code: ['Sans code', 'No code'],
  vc_st_paye: ['Payée', 'Paid'], vc_st_partiel: ['Remboursée en partie', 'Partly refunded'], vc_st_rembourse: ['Remboursée', 'Refunded'], vc_st_acompte: ['Acompte payé', 'Deposit paid'],
  vc_st_fois: ['Payée en partie', 'Partly paid'], vc_st_reste_1: ['{s}, reste 1 paiement', '{s}, 1 payment left'], vc_st_reste: ['{s}, reste {n} paiements', '{s}, {n} payments left'], vc_st_refus: ['Carte refusée', 'Card declined'], vc_st_echec: ['Arrêtée, non payée', 'Stopped, unpaid'], vc_d_fois: ['Paiements', 'Payments'], vc_d_fois_n: ['{p} sur {n} payés', '{p} of {n} paid'], vc_voir_plan: ['Voir les dates de paiement', 'See the payment dates'],
  vc_sc_tous: ['Tout scanné', 'All scanned'], vc_sc_partiel: ['Scan partiel', 'Partly scanned'], vc_sc_aucun: ['Pas scanné', 'Not scanned'],
  vc_n_commandes: ['commandes', 'orders'], vc_n_commandes_1: ['commande', 'order'], vc_n_encaisse: ['encaissés', 'collected'], vc_n_rembourse: ['remboursés', 'refunded'],
  vc_csv: ['Exporter en CSV', 'Export CSV'], vc_effacer: ['Effacer la recherche et les filtres', 'Clear search and filters'],
  vc_vide: ['Aucune commande ne correspond.', 'No order matches.'],
  vc_pages: ['{a} à {b} sur {n}', '{a} to {b} of {n}'], vc_prec: ['Précédentes', 'Previous'], vc_pagination: ['Pages des commandes', 'Order pages'], vc_suiv: ['Suivantes', 'Next'],
  vc_offert: ['Offert', 'Free'], vc_commande: ['Commande {n}, {d}', 'Order {n}, {d}'],
  vc_d_paye: ['payés', 'paid'], vc_d_billets: ['billets', 'tickets'], vc_d_billets_1: ['billet', 'ticket'], vc_d_personnes: ['personnes', 'people'], vc_d_personnes_1: ['personne', 'person'], vc_d_source: ['provenance', 'came from'], vc_direct: ['Direct', 'Direct'],
  vc_d_soiree: ['Billet', 'Ticket'], vc_d_ou: ['Destination', 'Destination'], vc_d_phase: ['Phase', 'Phase'], vc_d_code: ['Code promo', 'Promo code'], vc_d_remise: ['{c}, remise de {m}', '{c}, {m} off'],
  vc_d_entree: ['Entrée', 'Entry'], vc_d_scan: ['{f} sur {n} scannés', '{f} of {n} scanned'], vc_d_scan_1: ['Scanné', 'Scanned'], vc_d_rembourse: ['Remboursé', 'Refunded'], vc_d_reste: ['Reste à payer', 'Left to pay'], vc_d_paiement: ['Paiement Stripe', 'Stripe payment'], vc_d_client: ['E-mail', 'Email'],
  vc_d_soirees: ['Soirées choisies', 'Chosen parties'],
  vc_rembourser: ['Rembourser…', 'Refund…'], vc_ecrire: ['Écrire au client', 'Email the customer'], vc_voir_client: ['Toutes ses commandes', 'All their orders'], vc_voir_soiree: ['Voir la soirée', 'See the event'], vc_voir_resas: ['Voir les réservations', 'See the bookings'],
});

const PAR_PAGE = 25;
const TRIS = ['date_desc', 'date_asc', 'montant_desc', 'montant_asc', 'nom_asc'];
const VIDE = { q: '', release: '', code: '', statut: '', scan: '', tri: 'date', sens: 'desc', page: 0 };
/* Soirées d'une commande de pass (ou de plusieurs soirées) ; rien pour une commande d'une seule soirée. */
const soireesDe = c => { const l = c.soirees || []; return c.type === 'pass' || l.length > 1 || (l[0] && l[0].id !== c.evenement) ? l : []; };
const numero = c => c.ref || String(c.id || '').slice(-6).toUpperCase();
/* un seul billet : « Scanné » ou « Pas scanné » ; plusieurs : « 1 sur 2 scannés » */
const direScan = (faits, n) => (n > 1 ? t('vc_d_scan', { f: nombre(faits), n: nombre(n) }) : t(faits ? 'vc_d_scan_1' : 'vc_sc_aucun'));
/* en plusieurs fois : le statut dit aussi combien de paiements manquent */
const direStatut = (c, st) => { const n = st === 'fois' || st === 'refus' ? paiementsRestants(c) : 0, s = t('vc_st_' + st); return n ? t(n === 1 ? 'vc_st_reste_1' : 'vc_st_reste', { s, n: nombre(n) }) : s; };
const payeDe = c => (Number(c.montant) ? argent(c.montant, c.devise) : t('vc_offert'));

export function ligneCommande(ctx, c) {
  c = c.entiere ? { ...c.entiere, type: c.type } : c; /* filtre sur une soirée du panier : la ligne montre la commande complète */
  const st = statutDe(c), quoi = [c.type === 'voyage' ? t('vo_personnes', { n: nombre(c.quantite) }) : c.quantite > 1 ? `${nombre(c.quantite)} ×` : '', c.soiree].filter(Boolean).join(' ');
  return rang({ nom: c.nom || c.email || '—', valeur: payeDe(c), sous: quoi, sousDroite: [st === 'paye' ? null : el('span', { class: 'vz-st vz-st--' + st, texte: direStatut(c, st) }), st === 'paye' ? null : ', ', jourMois(c.date)],
    faire: () => panneauCommande(ctx, c), attrs: { 'data-vc-ouvrir': c.id } });
}

export function panneauCommande(ctx, c) {
  const sc = scanDe(c), st = statutDe(c), voyage = c.type === 'voyage', soirees = soireesDe(c);
  const ligne = (l, v) => (v ? rang({ nom: t(l), valeur: v }) : null);
  ouvrirPanneau({ titre: c.nom || c.email || '—', sous: t('vc_commande', { n: numero(c), d: jourHeure(c.date) }), cle: 'commande:' + c.id },
    el('dl', { class: 'vz-trio' }, ...[[payeDe(c), 'vc_d_paye'], [nombre(c.quantite), voyage ? 'vc_d_personnes' : 'vc_d_billets'], [c.source || t('vc_direct'), 'vc_d_source']].map(([v, k]) => el('div', {}, el('dt', { texte: t(k, { n: v }) }), el('dd', { texte: v })))),
    el('section', { 'data-vc-detail': c.id },
      ligne('vc_d_soiree', c.soiree), ligne('vc_d_ou', ctx.destinationDe(c)), ligne('vc_d_phase', (c.releases || []).map(r => (r.n > 1 ? `${r.n} × ${r.nom}` : r.nom)).join(', ')),
      rang({ nom: t('vc_statut'), valeur: el('span', { class: 'vz-st vz-st--' + st, texte: direStatut(c, st) }) }),
      c.rembourse ? ligne('vc_d_rembourse', argent(c.rembourse, c.devise)) : null, c.fois ? ligne('vc_d_fois', t('vc_d_fois_n', { p: nombre(c.fois.payes), n: nombre(c.fois.fois) })) : null, c.reste ? ligne('vc_d_reste', argent(c.reste, c.devise)) : null,
      c.code ? ligne('vc_d_code', c.remise ? t('vc_d_remise', { c: c.code, m: argent(c.remise, c.devise) }) : c.code) : null,
      sc.total ? ligne('vc_d_entree', direScan(sc.faits, sc.total)) : null, ligne('vc_d_client', c.email), ligne('vc_d_paiement', c.paiement)),
    soirees.length ? el('section', {}, el('h3', { texte: t('vc_d_soirees') }), el('ul', { class: 'vz-liste', role: 'list', 'data-vc-soirees': true }, ...soirees.map(x => el('li', {}, rang({ nom: x.nom, valeur: direScan(x.scannes, x.n), sous: jourMois(x.date), faire: ctx.connue(x.id) ? () => ctx.ouvrirSoiree(x.id, { email: c.email }) : null, attrs: { 'data-vc-de-soiree': x.id } }))))) : null,
    el('div', { class: 'vz-actes' },
      c.fois && ctx.voirPlan ? el('button', { type: 'button', class: 'vz-bt', 'data-vc-plan': c.paiement, texte: t('vc_voir_plan'), onclick: async e => { const b = e.currentTarget; b.disabled = true; b.setAttribute('aria-busy', 'true'); await ctx.voirPlan(c.paiement); b.disabled = false; b.removeAttribute('aria-busy'); } }) : null,
      !voyage && ctx.connue(c.evenement) ? el('button', { type: 'button', class: 'vz-bt', 'data-vc-soiree': c.evenement, texte: t('vc_voir_soiree'), onclick: () => ctx.ouvrirSoiree(c.evenement) }) : null,
      voyage ? el('button', { type: 'button', class: 'vz-bt', 'data-vc-resas': true, texte: t('vc_voir_resas'), onclick: () => { fermerPanneau(); ctx.ouvrirVoyages(); } }) : null,
      c.email ? el('a', { class: 'vz-bt', href: 'mailto:' + encodeURIComponent(c.email).replace('%40', '@'), texte: t('vc_ecrire') }) : null,
      c.email ? el('button', { type: 'button', class: 'vz-bt', 'data-vc-client': c.email, texte: t('vc_voir_client'), onclick: () => { fermerPanneau(); ctx.voirCommandes({ q: c.email }); } }) : null,
      !voyage && c.paiement && st !== 'rembourse' && ctx.connue(c.evenement) ? el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-vc-rembourser': c.id, texte: t('vc_rembourser'), onclick: () => ctx.ouvrirSoiree(c.evenement, { email: c.email }) }) : null));
}

const contient = (c, q) => !q || [c.nom, c.email, c.soiree, c.code, numero(c), c.id].some(x => pourChercher(x).includes(q));

/** etat.commandes (recherche, filtres, tri, page) est gardé d'un rendu à l'autre. `changer` : le fusionne depuis une autre vue. */
export const reglerCommandes = (etat, ch) => { etat.commandes = { ...VIDE, ...ch }; };

export function vueCommandes(ctx) {
  const { r } = ctx, e = ctx.etat.commandes ||= { ...VIDE };
  const releases = [...new Set(r.commandes.flatMap(c => (c.releases || []).map(x => x.nom)))].sort();
  const codes = [...new Set(r.commandes.map(c => String(c.code || '').toUpperCase()).filter(Boolean))].sort();
  const choix = (cle, libelle, options, valeur, poser) => {
    const s = el('select', { id: 'vc-' + cle }, ...options.map(([v, texte]) => el('option', { value: v, texte })));
    s.value = valeur; if (s.selectedIndex < 0) s.value = '';
    s.addEventListener('change', () => { poser(s.value); e.page = 0; dessiner(); });
    return el('div', { class: 'mka-champ' }, el('label', { for: 'vc-' + cle, texte: libelle }), s);
  };
  const filtre = (cle, options, tout = 'vc_tous') => choix(cle, t('vc_' + cle), [['', t(tout)], ...options], e[cle], v => { e[cle] = v; });
  const barre = () => [
    choix('tri', t('vc_trier'), TRIS.map(x => [x, t('vc_t_' + x)]), `${e.tri}_${e.sens}`, v => { [e.tri, e.sens] = v.split('_'); }),
    filtre('release', releases.map(x => [x, x]), 'vc_toutes'), filtre('code', [['sans', t('vc_sans_code')], ...codes.map(x => [x, x])]),
    filtre('statut', ['paye', 'fois', 'refus', 'echec', 'partiel', 'rembourse', 'acompte'].map(x => [x, t('vc_st_' + x)])), filtre('scan', ['tous', 'partiel', 'aucun'].map(x => [x, t('vc_sc_' + x)]))];
  const q = el('input', { id: 'vt-q', type: 'search', class: 'vz-cherche', autocomplete: 'off', enterkeyhint: 'search', placeholder: t('vc_chercher_ex'), 'aria-label': t('vc_chercher'), value: e.q });
  q.addEventListener('input', () => { e.q = q.value.trim(); e.page = 0; dessiner(); });
  const resume = el('span'), champs = el('div', { class: 'mka-filtres vz-champs', role: 'group', 'aria-label': t('vc_groupe') }, ...barre());
  const pli = el('details', { class: 'vz-pli', 'data-vc-filtres': true, open: !!(e.release || e.code || e.statut || e.scan) }, el('summary', {}, resume), el('div', { class: 'vz-pli-corps' }, champs));
  const trio = el('dl', { class: 'vz-trio', 'data-vc-compte': true, 'aria-live': 'polite' }), liste = el('div', { 'data-vc-liste': true, tabindex: '-1' });
  const pages = el('nav', { class: 'vz-pages', 'aria-label': t('vc_pagination') });
  const csv = el('button', { type: 'button', class: 'vz-bt', 'data-vc-csv': true, texte: t('vc_csv') });
  const tourner = d => { e.page += d; dessiner(); liste.focus({ preventScroll: true }); q.scrollIntoView({ block: 'start' }); };

  function dessiner() {
    const l = filtrerCommandes(r.commandes, e).filter(c => contient(c, pourChercher(e.q)));
    const n = ['release', 'code', 'statut', 'scan'].filter(k => e[k]).length, somme = champ => l.reduce((s, c) => s + (Number(c[champ]) || 0), 0);
    resume.textContent = n ? t('vc_filtres_n', { n }) : t('vc_filtres');
    remplir(trio, ...[[nombre(l.length), 'vc_n_commandes'], [argentRond(somme('montant'), r.devise), 'vc_n_encaisse'], [argentRond(somme('rembourse'), r.devise), 'vc_n_rembourse']].map(([v, k]) => el('div', {}, el('dt', { texte: t(k, { n: v }) }), el('dd', { texte: v }))));
    const nPages = Math.max(1, Math.ceil(l.length / PAR_PAGE));
    e.page = Math.min(e.page, nPages - 1);
    const a = e.page * PAR_PAGE;
    remplir(liste, ...(l.length ? [deux(...l.slice(a, a + PAR_PAGE).map(c => ligneCommande(ctx, c)))] : [vide(t('vc_vide')), e.q || n ? el('button', { type: 'button', class: 'vz-bt', 'data-vc-effacer': true, texte: t('vc_effacer'), onclick: () => { Object.assign(e, VIDE); q.value = ''; remplir(champs, ...barre()); dessiner(); q.focus(); } }) : null]));
    pages.hidden = nPages < 2;
    remplir(pages, el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-vc-prec': true, disabled: !e.page, texte: t('vc_prec'), onclick: () => tourner(-1) }),
      el('span', { class: 'vz-s', texte: t('vc_pages', { a: nombre(a + 1), b: nombre(Math.min(l.length, a + PAR_PAGE)), n: nombre(l.length) }) }),
      el('button', { type: 'button', class: 'mka-bt mka-bt--petit', 'data-vc-suiv': true, disabled: e.page >= nPages - 1, texte: t('vc_suiv'), onclick: () => tourner(1) }));
    csv.disabled = !l.length;
    csv.onclick = () => telechargerCsv(`commandes-${ctx.auj}.csv`, [
      ['order', 'date', 'name', 'email', 'event', 'type', 'releases', 'tickets', 'promo_code', 'discount', 'paid', 'currency', 'status', 'scanned', 'refunded', 'source'],
      ...l.map(c => [numero(c), c.date, c.nom, c.email, c.soiree, c.type, (c.releases || []).map(x => `${x.n}x ${x.nom}`).join(' / '), c.quantite, c.code || '', (c.remise || 0) / 100, (c.montant || 0) / 100, c.devise, statutDe(c), `${scanDe(c).faits}/${scanDe(c).total}`, (c.rembourse || 0) / 100, c.source || '']),
    ]);
  }
  dessiner();
  return [el('section', { class: 'vz-sec', 'data-vc': true, 'aria-label': t('vc_chercher') }, q, pli, trio, liste, pages, csv)];
}
