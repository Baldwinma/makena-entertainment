// Ventes, onglet Commandes : une ligne par commande, filtres propres (release, code, statut, scan) en plus des filtres
// partagés, tri par colonne, pages de 25 ; une ligne touchée ouvre son détail à droite (client, billets et scans,
// paiement, remboursement par le détail de la soirée).
import { t, etendre } from './i18n.js';
import { el, telechargerCsv } from './dom.js';
import { nombre } from './apercu.js';
import { filtrerCommandes, statutDe, scanDe } from './ventes-dash-calc.js';

etendre({
  vo_personnes: ['{n} pers.', '{n} ppl'], /* aussi pour les réservations de voyages.js */
  vc_release: ['Release', 'Release'], vc_code: ['Code', 'Code'], vc_statut: ['Statut', 'Status'], vc_scan: ['Scan', 'Scan'],
  vc_toutes: ['Toutes', 'All'], vc_tous: ['Tous', 'All'], vc_sans_code: ['Sans code', 'No code'],
  vc_st_paye: ['Payée', 'Paid'], vc_st_partiel: ['Remboursée en partie', 'Partly refunded'], vc_st_rembourse: ['Remboursée', 'Refunded'], vc_st_acompte: ['Acompte', 'Deposit'],
  vc_sc_tous: ['Tout scanné', 'All scanned'], vc_sc_partiel: ['Scan partiel', 'Partly scanned'], vc_sc_aucun: ['Pas scanné', 'Not scanned'],
  vc_compte: ['{n} commandes · {m}', '{n} orders · {m}'],
  vc_csv: ['Exporter en CSV', 'Export CSV'],
  vc_c_numero: ['N°', 'No.'], vc_c_date: ['Date', 'Date'], vc_c_client: ['Client', 'Customer'], vc_c_billets: ['Billets · release', 'Tickets · release'],
  vc_c_code: ['Code', 'Code'], vc_c_encaisse: ['Encaissé', 'Collected'], vc_c_statut: ['Statut', 'Status'], vc_c_scan: ['Scan', 'Scan'],
  vc_trier: ['Trier par {c}', 'Sort by {c}'],
  vc_vide: ['Aucune commande pour ces filtres.', 'No orders for these filters.'],
  vc_pages: ['{a}–{b} sur {n}', '{a}–{b} of {n}'], vc_prec: ['Précédentes', 'Previous'], vc_pagination: ['Pages des commandes', 'Order pages'], vc_suiv: ['Suivantes', 'Next'],
  vc_detail_vide: ['Touchez une commande pour son détail.', 'Tap an order for its detail.'],
  vc_d_date: ['Date', 'Date'], vc_d_ou: ['Destination · type', 'Destination · type'], vc_d_code: ['Code promo', 'Promo code'],
  vc_d_paiement: ['Paiement', 'Payment'], vc_d_billets: ['Billets', 'Tickets'], vc_d_total: ['Total', 'Total'], vc_d_rembourse: ['Remboursé', 'Refunded'],
  vc_d_scan: ['{f} scanné(s) sur {n}', '{f} scanned of {n}'], vc_d_remise: ['{c} · remise {m}', '{c} · discount {m}'],
  vc_d_reste: ['Reste à payer : {m}', 'Left to pay: {m}'],
  vc_rembourser: ['Rembourser…', 'Refund…'], vc_ecrire: ['Écrire au client', 'Email the customer'], vc_voir_client: ['Voir le client', 'See the customer'],
  vc_fermer: ['Fermer le détail', 'Close the detail'],
  vc_d_soirees: ['Soirées choisies', 'Chosen parties'], vc_d_so_n: ['× {n} · {f}/{n} scanné(s)', '× {n} · {f}/{n} scanned'],
  vc_ty_pass: ['Pass', 'Pass'], vc_ty_soiree: ['Event', 'Event'], vc_ty_voyage: ['Group trip', 'Group trip'],
});

const PAR_PAGE = 25;
const COLONNES = [['numero', 'vc_c_numero'], ['date', 'vc_c_date'], ['nom', 'vc_c_client'], [null, 'vc_c_billets'], [null, 'vc_c_code'], ['montant', 'vc_c_encaisse', 1], [null, 'vc_c_statut'], [null, 'vc_c_scan', 1]];
const HORS_TEL = [1, 3, 4, 7];
/* Soirées d'une commande de pass (ou de plusieurs soirées) ; rien pour une commande d'une seule soirée. */
const soireesDe = c => { const l = c.soirees || []; return c.type === 'pass' || l.length > 1 || (l[0] && l[0].id !== c.evenement) ? l : []; };
const jourCourt = iso => new Date(iso + 'T12:00:00').toLocaleDateString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const numero = c => c.ref || String(c.id || '').slice(-6).toUpperCase();
const billets = c => ((c.releases || []).length ? c.releases.map(r => `${r.n} × ${r.nom}`).join(', ') : `${nombre(c.quantite)} ×`);

/** ctx : { r, etat, argent, jourHeure, destinationDe(c), ouvrir(idSoiree, email), poserQ(texte) }. etat.commandes est gardé d'un rendu à l'autre. */
export function vueCommandes(ctx) {
  const { r, argent } = ctx;
  const e = ctx.etat.commandes ||= { release: '', code: '', statut: '', scan: '', tri: 'date', sens: 'desc', page: 0, choisie: '' };
  const option = (v, texte) => el('option', { value: v, texte });
  const releases = [...new Set(r.commandes.flatMap(c => (c.releases || []).map(x => x.nom)))].sort();
  const codes = [...new Set(r.commandes.map(c => String(c.code || '').toUpperCase()).filter(Boolean))].sort();
  if (e.release && !releases.includes(e.release)) e.release = '';
  if (e.code && e.code !== 'sans' && !codes.includes(e.code)) e.code = '';
  const choix = (id, libelle, valeur, options, cle) => {
    const s = el('select', { id }, ...options);
    s.value = valeur;
    s.addEventListener('change', () => { e[cle] = s.value; e.page = 0; dessiner(); });
    return el('div', { class: 'ad-champ' }, el('label', { for: id, texte: libelle }), s);
  };
  const barre = el('div', { class: 'ad-filtres ad-vc-filtres', role: 'group', 'aria-label': t('vt_filtres') },
    choix('vc-release', t('vc_release'), e.release, [option('', t('vc_toutes')), ...releases.map(x => option(x, x))], 'release'),
    choix('vc-code', t('vc_code'), e.code, [option('', t('vc_tous')), option('sans', t('vc_sans_code')), ...codes.map(x => option(x, x))], 'code'),
    choix('vc-statut', t('vc_statut'), e.statut, [option('', t('vc_tous')), ...['paye', 'partiel', 'rembourse', 'acompte'].map(x => option(x, t('vc_st_' + x)))], 'statut'),
    choix('vc-scan', t('vc_scan'), e.scan, [option('', t('vc_tous')), ...['tous', 'partiel', 'aucun'].map(x => option(x, t('vc_sc_' + x)))], 'scan'));
  const compte = el('p', { class: 'ad-vc-compte', 'aria-live': 'polite', 'data-vc-compte': true });
  const csv = el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vc-csv': true, texte: t('vc_csv') });
  const table = el('div', { class: 'ad-vc-table', tabindex: '0', role: 'region', 'aria-label': t('ve_commandes') });
  const pages = el('nav', { class: 'ad-vc-pages', 'aria-label': t('vc_pagination') });
  const detail = el('aside', { class: 'ad-vc-detail', 'data-vc-detail': true, tabindex: '-1', 'aria-live': 'polite' });
  let liste = [];

  function dessiner() {
    liste = filtrerCommandes(r.commandes, e);
    const total = liste.reduce((a, c) => a + (Number(c.montant) || 0), 0);
    compte.textContent = t('vc_compte', { n: nombre(liste.length), m: argent(total, r.devise) });
    csv.disabled = !liste.length;
    csv.onclick = () => telechargerCsv(`commandes-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['order', 'date', 'name', 'email', 'event', 'type', 'releases', 'tickets', 'promo_code', 'discount', 'paid', 'currency', 'status', 'scanned', 'refunded'],
      ...liste.map(c => [numero(c), c.date, c.nom, c.email, c.soiree, c.type, (c.releases || []).map(x => `${x.n}x ${x.nom}`).join(' / '), c.quantite, c.code || '', (c.remise || 0) / 100, (c.montant || 0) / 100, c.devise, statutDe(c), `${scanDe(c).faits}/${scanDe(c).total}`, (c.rembourse || 0) / 100]),
    ]);
    const nPages = Math.max(1, Math.ceil(liste.length / PAR_PAGE));
    e.page = Math.min(e.page, nPages - 1);
    const vue = liste.slice(e.page * PAR_PAGE, (e.page + 1) * PAR_PAGE);
    const entete = el('tr', {}, ...COLONNES.map(([cle, l, num]) => {
      const tri = cle && e.tri === cle ? (e.sens === 'asc' ? 'ascending' : 'descending') : null;
      return el('th', { scope: 'col', class: num ? 'ad-num' : null, 'aria-sort': tri }, cle
        ? el('button', { type: 'button', class: 'ad-vc-tri', 'data-vc-tri': cle, 'aria-label': t('vc_trier', { c: t(l) }), onclick: () => { e.sens = e.tri === cle && e.sens === 'desc' ? 'asc' : 'desc'; e.tri = cle; e.page = 0; dessiner(); } },
          el('span', { texte: t(l) }), el('span', { class: 'ad-vc-fleche', 'aria-hidden': 'true', texte: tri ? (tri === 'ascending' ? '↑' : '↓') : '↕' }))
        : t(l));
    }));
    const lignes = vue.map(c => {
      const st = statutDe(c), sc = scanDe(c);
      const ouvrir = el('button', { type: 'button', class: 'ad-vc-ouvrir', 'data-vc-ouvrir': c.id, 'aria-pressed': String(e.choisie === c.id), 'aria-controls': 'vc-detail', texte: numero(c), onclick: () => choisir(c.id) });
      const tr = el('tr', { 'data-vc-ligne': c.id, 'aria-selected': String(e.choisie === c.id) },
        el('th', { scope: 'row' }, ouvrir),
        el('td', { class: 'ad-vc-date', texte: ctx.jourHeure(c.date) }),
        el('td', {}, el('span', { class: 'ad-vc-nom', texte: c.nom || '—' }), el('span', { class: 'ad-vc-sous', texte: c.email || '' })),
        el('td', {}, el('span', { class: 'ad-vc-nom', texte: c.soiree || '—' }), el('span', { class: 'ad-vc-sous', texte: c.type === 'voyage' ? t('vo_personnes', { n: c.quantite }) : billets(c) })),
        el('td', { texte: c.code || '—' }),
        el('td', { class: 'ad-num', texte: argent(c.montant, c.devise) }),
        el('td', {}, el('span', { class: 'ad-vc-st ad-vc-st--' + st, texte: t('vc_st_' + st) })),
        el('td', { class: 'ad-num ad-vc-scan--' + sc.etat, texte: sc.total ? `${sc.faits}/${sc.total}` : '—' }));
      tr.addEventListener('click', evt => { if (evt.target.closest('button, a')) return; choisir(c.id); });
      return tr;
    });
    table.replaceChildren(el('table', { class: 'ad-table ad-vc-t' }, el('thead', {}, entete),
      el('tbody', {}, ...(lignes.length ? lignes : [el('tr', {}, el('td', { colspan: String(COLONNES.length), class: 'ad-vide', texte: t('vc_vide') }))]))));
    /* téléphone : date, billets, code et scan masqués, le tableau tient en entier ; le détail les montre */
    table.querySelectorAll('tr').forEach(tr => { if (tr.children.length === COLONNES.length) HORS_TEL.forEach(k => tr.children[k].classList.add('ad-vc-hors-tel')); });
    const a = liste.length ? e.page * PAR_PAGE + 1 : 0, b = Math.min(liste.length, (e.page + 1) * PAR_PAGE);
    pages.replaceChildren(
      el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vc-prec': true, disabled: e.page === 0, texte: t('vc_prec'), onclick: () => { e.page -= 1; dessiner(); table.focus(); } }),
      el('span', { class: 'ad-vc-pos', texte: t('vc_pages', { a: nombre(a), b: nombre(b), n: nombre(liste.length) }) }),
      el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vc-suiv': true, disabled: e.page >= nPages - 1, texte: t('vc_suiv'), onclick: () => { e.page += 1; dessiner(); table.focus(); } }));
    if (e.choisie && !liste.some(c => c.id === e.choisie)) e.choisie = '';
    dessinerDetail();
  }

  function choisir(id) {
    e.choisie = e.choisie === id ? '' : id;
    table.querySelectorAll('[data-vc-ligne]').forEach(tr => { const oui = tr.dataset.vcLigne === e.choisie; tr.setAttribute('aria-selected', String(oui)); tr.querySelector('[data-vc-ouvrir]').setAttribute('aria-pressed', String(oui)); });
    dessinerDetail();
    if (e.choisie && matchMedia('(max-width: 1099.98px)').matches) detail.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  function dessinerDetail() {
    const c = liste.find(x => x.id === e.choisie);
    section.dataset.vcOuvert = c ? 'oui' : 'non';
    if (!c) { detail.replaceChildren(el('p', { class: 'ad-vide', texte: t('vc_detail_vide') })); return; }
    const sc = scanDe(c), st = statutDe(c);
    const ligne = (l, ...v) => el('div', { class: 'ad-vc-d-l' }, el('dt', { texte: t(l) }), el('dd', {}, ...v));
    detail.replaceChildren(
      el('div', { class: 'ad-vc-d-tete' },
        el('div', {}, el('h3', { id: 'vc-detail-t', texte: c.nom || c.email || '—' }), el('p', { class: 'ad-vc-sous', texte: `${numero(c)} · ${c.email || ''}` })),
        el('button', { type: 'button', class: 'ad-bt ad-bt--petit ad-vc-fermer', 'aria-label': t('vc_fermer'), texte: '×', onclick: () => choisir(c.id) })),
      el('dl', { class: 'ad-vc-d' },
        ligne('vd_c_etat', el('span', { class: 'ad-vc-st ad-vc-st--' + st, texte: t('vc_st_' + st) })),
        ligne('vc_d_date', ctx.jourHeure(c.date)),
        ligne('vc_d_ou', [ctx.destinationDe(c), t('vc_ty_' + (c.type || 'soiree'))].filter(Boolean).join(' · ')),
        c.code ? ligne('vc_d_code', t('vc_d_remise', { c: c.code, m: argent(c.remise, c.devise) })) : null,
        c.paiement ? ligne('vc_d_paiement', el('code', { texte: c.paiement })) : null),
      el('h4', { texte: `${t('vc_d_billets')} · ${c.soiree || ''}` }),
      el('ul', { class: 'ad-vc-billets', role: 'list' }, ...((c.releases || []).length ? c.releases : [{ nom: c.type === 'voyage' ? t('vo_personnes', { n: c.quantite }) : '—', n: c.type === 'voyage' ? '' : c.quantite }])
        .map(x => el('li', {}, el('span', { texte: x.nom }), el('span', { class: 'ad-num', texte: x.n ? `× ${x.n}` : '' })))),
      soireesDe(c).length ? el('h4', { texte: t('vc_d_soirees') }) : null,
      soireesDe(c).length ? el('ul', { class: 'ad-vc-billets ad-vc-soirees', role: 'list', 'data-vc-soirees': true }, ...soireesDe(c).map(x => el('li', {},
        el('span', { class: 'ad-vc-so-nom' }, el('span', { texte: x.nom }), x.date ? el('span', { class: 'ad-vc-sous', texte: jourCourt(x.date) }) : null),
        el('span', { class: 'ad-num', texte: t('vc_d_so_n', { n: x.n, f: x.scannes }) })))) : null,
      sc.total ? el('p', { class: 'ad-vc-scan--' + sc.etat, texte: t('vc_d_scan', { f: sc.faits, n: sc.total }) }) : null,
      el('dl', { class: 'ad-vc-d ad-vc-d--total' },
        ligne('vc_d_total', el('strong', { texte: argent(c.montant, c.devise) })),
        c.rembourse ? ligne('vc_d_rembourse', argent(c.rembourse, c.devise)) : null,
        c.reste ? ligne('vc_d_total', t('vc_d_reste', { m: argent(c.reste, c.devise) })) : null),
      el('div', { class: 'ad-actions ad-vc-actions' },
        c.type !== 'voyage' && c.evenement && ctx.ouvrir ? el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vc-rembourser': c.id, texte: t('vc_rembourser'), onclick: () => ctx.ouvrir(c.evenement, c.email) }) : null,
        c.email ? el('a', { class: 'ad-bt ad-bt--petit', href: 'mailto:' + c.email, texte: t('vc_ecrire') }) : null,
        c.email ? el('button', { type: 'button', class: 'ad-bt ad-bt--petit', 'data-vc-client': c.email, texte: t('vc_voir_client'), onclick: () => ctx.poserQ(c.email) }) : null));
  }

  const section = el('div', { class: 'ad-vc', 'data-vc': true, 'data-vc-ouvert': 'non' },
    barre,
    el('div', { class: 'ad-vc-split' },
      el('div', { class: 'ad-carte ad-vc-liste' }, el('div', { class: 'ad-vc-tete' }, compte, csv), table, pages),
      el('div', { class: 'ad-carte ad-vc-cote', id: 'vc-detail' }, detail)));
  dessiner();
  return section;
}
