// Ventes sur téléphone (390 px), version 1 choisie : couleurs du logo + cyan, titres courts numérotés,
// 4 chiffres clés par ligne, blocs par paires côte à côte, tableaux entiers, Commandes : table puis détail dessous.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const ilYa = n => new Date(Date.now() - n * 86400000).toISOString();

const TABLEAU = {
  destinations: [{ id: 'portimao', nom: 'Portimão' }, { id: 'dc', nom: 'Washington D.C.' }],
  evenements: [
    { id: 'pt_welcome', nom: 'Welcome Party', date: '2027-06-05', annee: '2027', destination: 'portimao', type: 'soiree', devise: 'eur', prix: [{ nom: 'Early', montant: 1500, capacite: 20 }, { nom: 'Second', montant: 2000, capacite: 30 }] },
    { id: 'pt_vip', nom: 'VIP Infinite', date: '2027-06-05', annee: '2027', destination: 'portimao', type: 'pass', devise: 'eur', prix: [{ nom: 'VIP', montant: 30000, capacite: 10 }] },
    { id: 'pt_old', nom: 'Welcome Party', date: '2026-06-05', annee: '2026', destination: 'portimao', type: 'soiree', devise: 'eur', prix: [{ nom: 'Early', montant: 1500, capacite: 20 }] },
    { id: 'dc_boat', nom: 'All White Boat', date: '2027-09-04', annee: '2027', destination: 'dc', type: 'soiree', devise: 'usd', prix: [{ nom: 'GA', montant: 5000, capacite: null }] },
  ],
  commandes: [
    { id: 'c1', date: ilYa(0), nom: 'Ana', email: 'ana@x.io', montant: 3000, devise: 'eur', quantite: 2, reelle: 2, evenement: 'pt_welcome', soiree: 'Welcome Party', code: 'ANA10', remise: 300, releases: [{ nom: 'Early', n: 2 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_1' },
    { id: 'c2', date: ilYa(40), nom: 'Bo', email: 'bo@x.io', montant: 30000, devise: 'eur', quantite: 1, reelle: 13, evenement: 'pt_vip', soiree: 'VIP Infinite', code: '', remise: 0, releases: [{ nom: 'VIP', n: 1 }], scannes: 0, annules: 0, rembourse: 0, paiement: 'pi_2' },
    { id: 'c4', date: '2025-12-01T10:00:00Z', nom: 'Di', email: 'di@x.io', montant: 1500, devise: 'eur', quantite: 1, reelle: 1, evenement: 'pt_old', soiree: 'Welcome Party', code: 'ANA10', remise: 150, releases: [{ nom: 'Early', n: 1 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_4' },
    { id: 'c3', date: '2025-03-10T10:00:00Z', nom: 'Cy', email: 'cy@x.io', montant: 5000, devise: 'usd', quantite: 1, reelle: 1, evenement: 'dc_boat', soiree: 'All White Boat', code: 'ANA10', remise: 500, releases: [{ nom: 'GA', n: 1 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_3' },
  ],
  voyages: [],
  codes: [{ code: 'ANA10', ambassadeur: 'Ana Lima', source: 'ambassadeur' }],
  taux: { usd: 1, eur: 0.8 },
};
const RESUME = { totaux: { revenu: 0, commandes: 0, billets: 0, panier: 0, acheteurs: 0, devise: 'eur' }, tendance: { revenu30: 0, revenuPrec: 0 }, parJour: [], parSoiree: [], recentes: [], tableau: TABLEAU };
const routes = {
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: TABLEAU.evenements.map(e => ({ id: e.id, name: e.nom })) })),
  '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, RESUME)),
  '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, { eventName: 'x', fullRefundOrders: [], partialRefundOrders: [] })),
  '**/.netlify/functions/admin-event-blast*': r => r.fulfill(json(200, { buyers: [] })),
  '**/.netlify/functions/admin-trip-bookings': r => r.fulfill(json(200, { bookings: [] })),
  '**/.netlify/functions/admin-send-reminder': r => r.fulfill(json(200, { bookings: [] })),
  '**/.netlify/functions/admin-trip-blast': r => r.fulfill(json(200, { contacts: [] })),
};
const ouvrir = async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(srv.url + '/admin#/ventes');
  await p.waitForSelector('[data-vt] [data-vd] [data-tuile="encaisse"]');
  return p;
};
const boite = (p, sel) => p.$eval(sel, x => { const r = x.getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; });
const cote = async (p, a, c, quoi) => {
  const [x, y] = [await boite(p, a), await boite(p, c)];
  assert.ok(Math.abs(x.top - y.top) <= 2 && y.left >= x.right - 1, `${quoi} côte à côte (${JSON.stringify([x, y])})`);
};
const entier = async (p, sel, quoi) => assert.ok(await p.$eval(sel, x => x.scrollWidth <= x.clientWidth + 1), quoi + ' visible en entier, sans défilement');
const num = (p, sel) => p.$eval(sel + ' .ad-vd-num', x => x.textContent);
const controles = async p => {
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement de page');
  const petits = await p.evaluate(() => [...document.querySelectorAll('[data-vt] *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12).map(x => x.textContent.trim()));
  assert.deepEqual(petits, [], 'aucun texte sous 12 px');
  const champs = await p.$$eval('[data-vt] select, [data-vt] input', l => l.filter(x => x.getClientRects().length && !x.closest('.ad-vt-filtres, .ad-vc-filtres')).map(x => parseFloat(getComputedStyle(x).fontSize)).filter(s => s < 16));
  assert.deepEqual(champs, [], 'champs à 16 px (pas de zoom iOS)');
  /* filtres : 13 px (demande du propriétaire), sauf sur iPhone où ils restent à 16 px. Règle lue dans la feuille, puis jouée sans sa condition. */
  const surIphone = await p.evaluate(() => {
    const trouver = l => [...l].flatMap(r => (r instanceof CSSSupportsRule && r.conditionText.includes('-webkit-touch-callout') ? [r] : r.cssRules ? trouver(r.cssRules) : []));
    const regles = trouver([...document.styleSheets].flatMap(f => [...f.cssRules])).flatMap(r => [...r.cssRules].map(x => x.cssText));
    const st = document.createElement('style'); st.textContent = regles.join('\n'); document.head.append(st);
    const t = [...document.querySelectorAll(':is(.ad-vt-filtres,.ad-vc-filtres) :is(select,input)')].filter(x => x.getClientRects().length).map(x => parseFloat(getComputedStyle(x).fontSize));
    st.remove(); return t;
  });
  assert.ok(surIphone.length && surIphone.every(x => x === 16), 'filtres à 16 px sur iPhone : ' + surIphone);
  const titres = await p.$$eval('[data-vd] :is(h3, h4, .ad-vd-kpi .ad-stat-l), [data-vt-onglet], [data-vd-vue]', l => l.filter(x => x.getClientRects().length)
    .filter(x => { const r = document.createRange(); r.selectNodeContents(x); const q = [...r.getClientRects()].filter(z => z.width > 1); const t = q.map(z => z.top); return (q.length && Math.max(...t) - Math.min(...t) > parseFloat(getComputedStyle(x).fontSize) * 0.8) || x.scrollWidth > x.clientWidth + 1; })
    .map(x => x.textContent.trim()));
  assert.deepEqual(titres, [], 'titres sur une ligne, en entier');
  assert.deepEqual(p.errs, []);
};

test('téléphone : 5 onglets visibles, filtres sur 2 lignes qui défilent, 4 chiffres clés par ligne aux couleurs du logo, titres numérotés', async () => {
  const p = await ouvrir();
  const onglets = await p.$eval('.ad-vt-onglets', z => { const r = z.getBoundingClientRect(); return [...z.querySelectorAll('[data-vt-onglet]')].map(o => o.getBoundingClientRect()).every(o => o.left >= r.left - 1 && o.right <= r.right + 1); });
  assert.ok(onglets, 'les 5 onglets tiennent sur la largeur');
  const lignes = await p.$$eval('.ad-vt-filtres > .ad-champ', l => new Set(l.filter(x => x.getClientRects().length).map(x => Math.round(x.getBoundingClientRect().top))).size);
  assert.equal(lignes, 2, 'filtres sur deux lignes');
  assert.ok(await p.$eval('.ad-vt-filtres', x => x.scrollWidth > x.clientWidth && getComputedStyle(x).overflowX === 'auto'), 'filtres qui défilent à l’horizontale');
  const champs = await p.$$eval('.ad-vt-filtres :is(select,input)', l => l.filter(x => x.getClientRects().length).map(x => ({ t: parseFloat(getComputedStyle(x).fontSize), h: x.getBoundingClientRect().height, cadre: x.clientHeight })));
  assert.ok(champs.length >= 6 && champs.every(c => c.t === 13 && c.h >= 44 && c.cadre <= 36), 'filtres petits à l’œil, zone à toucher de 44 px : ' + JSON.stringify(champs));
  const hauts = await p.$$eval('[data-vd-kpis] [data-tuile]', l => l.slice(0, 4).map(x => Math.round(x.getBoundingClientRect().top)));
  assert.equal(new Set(hauts).size, 1, '4 chiffres clés sur la même ligne');
  const fond = s => p.$eval(`[data-tuile="${s}"]`, x => getComputedStyle(x).backgroundColor);
  assert.equal(await fond('encaisse'), 'rgb(224, 51, 122)');
  assert.equal(await fond('billets'), 'rgb(242, 144, 42)');
  assert.equal(await fond('commandes'), 'rgb(43, 189, 183)');
  const pal = await p.evaluate(() => ['--vd-c1', '--vd-c2', '--vd-c3'].map(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim().toUpperCase()));
  assert.deepEqual(pal, ['#2BBDB7', '#E0337A', '#F2902A']);
  assert.match(await p.textContent('[data-vd-courbe] h3'), /Encaissé \/ (jour|semaine|mois)/);
  assert.match(await p.textContent('[data-vd-meilleures] h3'), /Top ventes/);
  assert.deepEqual([await num(p, '[data-vd-courbe]'), await num(p, '[data-vd-destinations]'), await num(p, '[data-vd-types]'), await num(p, '[data-vd-meilleures]')], ['01', '02', '03', '04']);
  await cote(p, '[data-vd-destinations]', '[data-vd-types]', 'Par destination et Par type');
  const [ty, top] = [await boite(p, '[data-vd-types]'), await boite(p, '[data-vd-meilleures]')];
  assert.ok(top.top >= ty.bottom - 1, 'Top ventes juste en dessous');
  await entier(p, '[data-vd-meilleures] .ad-vd-table', 'Top ventes');
  await controles(p);
});

test('téléphone : remplissage + détail, rythme + En bref, répartition + heures, codes et récap entiers', async () => {
  const p = await ouvrir();
  await p.click('[data-vd-vue="remplissage"]');
  await p.click('[data-vd-event="pt_welcome"]');
  assert.equal(await num(p, '[data-vd-remplissage]'), '05', 'la numérotation suit les vues');
  assert.match(await p.textContent('[data-vd-remplissage] h3'), /^\d+Remplissage$/);
  await cote(p, '[data-vd-remplissage] .ad-vd-defile', '[data-vd-detail]', 'Remplissage et détail');
  await cote(p, '[data-vd-rythme] .ad-vd-split--lire > div', '[data-vd-lire]', 'Rythme et En bref');
  assert.equal(await p.textContent('[data-vd-lire] h4'), 'En bref');
  assert.match(await p.textContent('[data-vd-rythme] h3'), /Rythme vs 2026/);
  await controles(p);

  await p.click('[data-vd-vue="ou"]');
  assert.match(await p.textContent('[data-vd-anneaux] h3'), /Répartition/);
  assert.match(await p.textContent('[data-vd-chaleur] h3'), /Heures d’achat/);
  await cote(p, '[data-vd-anneaux]', '[data-vd-chaleur]', 'Répartition et Heures d’achat');
  const cases = await p.$$eval('button.ad-vd-case', l => l.map(x => x.getBoundingClientRect()).filter(r => r.width < 24 || r.height < 24).length);
  assert.equal(cases, 0, 'cases des heures d’au moins 24 × 24 px');
  await entier(p, '[data-vd-chaleur] .ad-vd-chaleur-cadre', 'Heures d’achat');
  await controles(p);

  await p.click('[data-vd-vue="codes"]');
  assert.match(await p.textContent('[data-vd-codes] h3'), /Ambassadeurs et codes$/);
  await entier(p, '[data-vd-codes] .ad-vd-table', 'Tableau ambassadeurs et codes');
  await cote(p, '[data-vd-part]', '[data-vd-liees]', 'Part par type et Commandes liées');
  await controles(p);

  await p.click('[data-vd-vue="recap"]');
  await entier(p, '[data-vt-t-soirees] .ad-vt-table', 'Récap par année');
  assert.match(await p.textContent('[data-vt-t-soirees] h3'), /Récap par année/);
  await controles(p);
});

test('téléphone : Commandes = tableau entier puis détail en dessous', async () => {
  const p = await ouvrir();
  await p.click('[data-vt-onglet="commandes"]');
  await p.waitForSelector('[data-vc-ligne]');
  await entier(p, '.ad-vc-table', 'Tableau des commandes');
  await p.click('[data-vc-ouvrir="c1"]');
  const [t, d] = [await boite(p, '.ad-vc-liste'), await boite(p, '#vc-detail')];
  assert.ok(d.top >= t.bottom - 1, 'détail sous le tableau');
  await controles(p);
});
