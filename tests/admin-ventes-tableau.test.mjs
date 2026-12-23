// Ventes : onglets Dashboard (graphes qui se filtrent entre eux, remplissage, codes, récap pliable) et Commandes
// (table triable + panneau de détail), filtres partagés, devise unique, personnalisation.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const auj = new Date().toISOString().slice(0, 10);
const ilYa = n => new Date(Date.now() - n * 86400000).toISOString();

const TABLEAU = {
  destinations: [{ id: 'portimao', nom: 'Portimão' }, { id: 'dc', nom: 'Washington D.C.' }],
  evenements: [
    { id: 'pt_welcome', nom: 'Welcome Party', date: '2027-06-05', destination: 'portimao', type: 'soiree', devise: 'eur', prix: [{ nom: 'Early', montant: 1500, capacite: 20 }, { nom: 'Second', montant: 2000, capacite: 30 }] },
    { id: 'pt_vip', nom: 'VIP Infinite', date: '2027-06-05', destination: 'portimao', type: 'pass', devise: 'eur', prix: [{ nom: 'VIP', montant: 30000, capacite: 10 }] },
    { id: 'dc_boat', nom: 'All White Boat', date: '2027-09-04', destination: 'dc', type: 'soiree', devise: 'usd', prix: [{ nom: 'GA', montant: 5000, capacite: null }] },
  ],
  commandes: [
    { id: 'c1', date: ilYa(0), nom: 'Ana', email: 'ana@x.io', montant: 3000, devise: 'eur', quantite: 2, reelle: 2, evenement: 'pt_welcome', soiree: 'Welcome Party', code: 'ANA10', remise: 300, releases: [{ nom: 'Early', n: 2 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_1', source: 'instagram', campagne: 'welcome' },
    { id: 'c2', date: ilYa(40), nom: 'Bo', email: 'bo@x.io', montant: 30000, devise: 'eur', quantite: 1, reelle: 13, evenement: 'pt_vip', soiree: 'VIP Infinite', code: '', remise: 0, releases: [{ nom: 'VIP', n: 1 }], scannes: 0, annules: 0, rembourse: 0, paiement: 'pi_2' },
    { id: 'c3', date: '2025-03-10T10:00:00Z', nom: 'Cy', email: 'cy@x.io', montant: 5000, devise: 'usd', quantite: 1, reelle: 1, evenement: 'dc_boat', soiree: 'All White Boat', code: 'ANA10', remise: 500, releases: [{ nom: 'GA', n: 1 }], scannes: 1, annules: 0, rembourse: 0, paiement: 'pi_3' },
  ],
  voyages: [{ id: 'v1', ref: 'AS-1', sejour: 'AS2027', nomSejour: 'Afriskii 2027', nom: 'Dee', email: 'dee@x.io', date: ilYa(1), personnes: 3, total: 90000, paye: 30000, devise: 'usd', statut: 'paye' }],
  codes: [{ code: 'ANA10', ambassadeur: 'Ana Lima', source: 'ambassadeur' }],
  invitations: [{ code: 'abcd2345', email: 'lea@x.io', nom: 'Léa', ventes: 2, soirees: 5, cadeaux: 1 }, { code: 'zzzz9999', email: 'sam@x.io', nom: '', ventes: 1, soirees: 1, cadeaux: 0 }],
  taux: { usd: 1, eur: 0.8 },
};
const RESUME = { totaux: { revenu: 0, commandes: 0, billets: 0, panier: 0, acheteurs: 0, devise: 'usd' }, tendance: { revenu30: 0, revenuPrec: 0 }, parJour: [], parSoiree: [], recentes: [], tableau: TABLEAU };
const routes = {
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: TABLEAU.evenements.map(e => ({ id: e.id, name: e.nom })) })),
  '**/.netlify/functions/admin-sales-summary': r => r.fulfill(json(200, RESUME)),
  '**/.netlify/functions/admin-event-orders*': r => r.fulfill(json(200, { eventName: 'x', fullRefundOrders: [], partialRefundOrders: [] })),
  '**/.netlify/functions/admin-event-blast*': r => r.fulfill(json(200, { buyers: [] })),
  '**/.netlify/functions/admin-trip-bookings': r => r.fulfill(json(200, { bookings: [{ id: 'b1', booking_ref: 'AS-1', trip_id: 'AS2027', payment_status: 'paid', guest_count: 3, price_per_person: 30000, deposit_total: 30000, primary_first_name: 'Dee', primary_email: 'dee@x.io', guests: [] }] })),
  '**/.netlify/functions/admin-send-reminder': r => r.fulfill(json(200, { bookings: [] })),
  '**/.netlify/functions/admin-trip-blast': r => r.fulfill(json(200, { contacts: [] })),
  '**/.netlify/functions/admin-listes': r => r.fulfill(json(200, { listes: [
    { liste: 'notif:paris', type: 'notif', id: 'paris', nom: 'paris', inscrits: [{ email: 'ana@x.io', t: '2026-12-02T10:00:00Z' }, { email: 'bo@x.io', t: '2026-12-01T10:00:00Z' }] },
    { liste: 'attente:dc_boat', type: 'attente', id: 'dc_boat', nom: 'All White Boat', inscrits: [{ email: 'cy@x.io', t: '2026-12-03T10:00:00Z' }] },
  ] })),
};
routes['**/.netlify/functions/admin-groupes'] = r => r.fulfill(json(200, { groupes: [
  { id: 'aaaaaaaaaaaa', ticketId: 'pt_welcome', nomSoiree: 'Welcome Party', tierName: 'Early', montant: 1500, devise: 'eur', cree: '2026-12-01T10:00:00Z', expire: '2026-12-03T10:00:00Z', clos: false, payees: 1,
    parts: [{ nom: 'Lio', email: 'lio@x.io', statut: 'attente' }, { nom: 'Ana', email: 'ana@x.io', statut: 'paye' }, { nom: 'Bob', email: 'bob@x.io', statut: 'libere' }] },
] }));
const ids = (p, sel, attr) => p.$$eval(sel, (l, a) => l.filter(x => x.getClientRects().length).map(x => x.getAttribute(a)), attr);
const ouvrir = async (b, largeur) => {
  const p = await ouvrirAdmin(b, srv, { largeur, routes });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(srv.url + '/admin#/ventes');
  await p.waitForSelector('[data-vt] [data-vd] [data-tuile="encaisse"]');
  return p;
};
const controles = async (p, largeur) => {
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
  const petits = await p.evaluate(() => [...document.querySelectorAll('[data-vt] *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12).map(x => x.textContent.trim()));
  assert.deepEqual(petits, [], 'aucun texte sous 12 px');
  /* les cases de la carte de chaleur (grille dense) suivent le minimum WCAG 2.5.8 : 24 × 24 px */
  const cibles = await p.$$eval('[data-vt] button, [data-vt] select, [data-vt] input', l => l.filter(x => x.getClientRects().length)
    .map(x => { const r = x.getBoundingClientRect(); return x.matches('.ad-vd-case') ? (r.height >= 24 && r.width >= 24 ? 44 : r.height) : r.height; }).filter(h => h < 44));
  assert.deepEqual(cibles, [], 'cibles 44 px');
  assert.deepEqual(p.errs, []);
};

test('dashboard : chiffres, devise, barres et anneaux qui filtrent, remplissage, chaleur, codes, récap pliable', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(b, largeur);
    assert.equal(await p.getAttribute('[data-vt-onglet="dashboard"]', 'aria-selected'), 'true');
    assert.match(await p.textContent('[data-vt-onglet="commandes"] [data-vt-n]'), /4/);
    // une seule devise : 30 € + 300 € + (50 $ + 300 $) × 0,8 = 610 €
    assert.match(await p.textContent('[data-tuile="encaisse"]'), /610,00\s€|€610\.00/);
    await p.selectOption('#vt-devise', 'usd');
    assert.match(await p.textContent('[data-tuile="encaisse"]'), /762,50\s\$|\$762\.50/, 'converti en dollars');
    assert.equal(await p.evaluate(() => localStorage.getItem('mk-ventes-devise')), 'usd', 'devise gardée');
    await p.selectOption('#vt-devise', 'eur');
    // Barre de destination : filtre tout le tableau, un second clic l'enlève
    await p.click('[data-vd-dest="dc"]');
    assert.equal(await p.inputValue('#vt-destination'), 'dc');
    assert.equal(await p.getAttribute('[data-vd-dest="dc"]', 'aria-pressed'), 'true');
    assert.match(await p.textContent('[data-tuile="encaisse"]'), /40,00\s€|€40\.00/);
    await p.click('[data-vd-dest="dc"]');
    assert.equal(await p.inputValue('#vt-destination'), '');
    // Vues : une vue à la fois, la vue choisie reste après un filtre
    assert.deepEqual(await ids(p, '[data-vd-vue]', 'data-vd-vue'), ['apercu', 'visiteurs', 'remplissage', 'ou', 'codes', 'recap']);
    assert.equal(await p.locator('[data-vd-remplissage]').count(), 0, 'une vue à la fois');
    await p.click('[data-vd-vue="ou"]');
    assert.equal(await p.getAttribute('[data-vd-vue="ou"]', 'aria-pressed'), 'true');
    assert.equal(await p.locator('[data-vd-kpis]').count(), 0);
    // Anneaux : un arc pose un filtre, le fil d'Ariane l'enlève
    await p.locator('[data-vd-anneaux] .ad-vd-arc--n1').first().dispatchEvent('click');
    assert.notEqual(await p.inputValue('#vt-destination'), '');
    await p.click('[data-vd-fil="tout"]');
    assert.equal(await p.inputValue('#vt-destination'), '');
    assert.equal(await p.getAttribute('[data-vd-vue="ou"]', 'aria-pressed'), 'true', 'vue gardée après un filtre');
    // Chaleur : un créneau liste ses commandes
    await p.click('button[data-vd-case] >> nth=0');
    assert.ok(await p.locator('[data-vd-creneau] [data-vd-creneau-cmd]').count() >= 1);
    await controles(p, largeur);
    // Remplissage : un event ouvre son détail à droite, releases comprises
    await p.click('[data-vd-vue="remplissage"]');
    await p.click('[data-vd-event="pt_welcome"]');
    assert.match(await p.textContent('[data-vd-detail]'), /Early/);
    await p.click('[data-vd-ouvrir="pt_welcome"]');
    assert.equal(await p.getAttribute('[data-vt-onglet="soiree"]', 'aria-selected'), 'true', 'onglet Une soirée');
    assert.equal(await p.inputValue('#ve-soiree'), 'pt_welcome');
    assert.equal(await p.isVisible('#vt-periode'), false, 'filtres du tableau cachés');
    await p.click('[data-vt-onglet="dashboard"]');
    assert.equal(await p.isVisible('#ve-soiree'), false, 'détail seulement dans son onglet');
    assert.equal(await p.getAttribute('[data-vd-vue="remplissage"]', 'aria-pressed'), 'true', 'vue gardée');
    await controles(p, largeur);
    // Codes : ambassadeur et commandes liées
    await p.click('[data-vd-vue="codes"]');
    assert.match(await p.textContent('[data-vt-code="ANA10"]'), /Ana Lima/);
    await p.click('[data-vt-code="ANA10"] button');
    assert.deepEqual(await ids(p, '[data-vd-liees] [data-vd-liee]', 'data-vd-liee'), ['c1', 'c3']);
    // Sources des pubs : encaissé par source, « Direct » sans source
    assert.deepEqual(await ids(p, '[data-vd-sources] [data-vd-source]', 'data-vd-source'), ['instagram', 'direct']);
    assert.match(await p.textContent('[data-vd-source="instagram"]'), /instagram/i);
    assert.match(await p.textContent('[data-vd-source="direct"]'), /Direct/);
    // Liens d'invitation : du plus actif au moins actif, soirées achetées et codes gagnés
    assert.deepEqual(await ids(p, '[data-vd-invits] [data-vd-invit]', 'data-vd-invit'), ['abcd2345', 'zzzz9999']);
    assert.match(await p.textContent('[data-vd-invit="abcd2345"]'), /Léa[\s\S]*5[\s\S]*1/);
    await controles(p, largeur);
    // Récap année > groupe > Pass/Events, pliable
    await p.click('[data-vd-vue="recap"]');
    assert.deepEqual(await ids(p, '[data-vt-ligne]', 'data-vt-ligne'), ['pt_vip', 'pt_welcome', 'dc_boat']);
    assert.match(await p.textContent('[data-vt-t-soirees] [data-vt-total]'), /Total/);
    assert.match(await p.textContent('[data-vt-ligne="dc_boat"]'), /Illimitée/);
    await p.click('[data-vt-plier="a:2027"]');
    assert.equal(await p.getAttribute('[data-vt-plier="a:2027"]', 'aria-expanded'), 'false');
    assert.equal(await p.locator('[data-vt-ligne]:visible').count(), 0, 'année repliée');
    await p.click('[data-vt-plier="a:2027"]');
    assert.equal(await p.locator('[data-vt-ligne]:visible').count(), 3);
    await controles(p, largeur);
    // Période : dates choisies
    await p.selectOption('#vt-periode', 'perso');
    await p.fill('#vt-du', '2025-03-01'); await p.fill('#vt-au', '2025-03-31');
    await p.dispatchEvent('#vt-au', 'change');
    assert.match(await p.textContent('[data-vt-onglet="commandes"] [data-vt-n]'), /1/);
    assert.equal(await p.isVisible('[data-vt-effacer]'), false, 'la période seule n’est pas un filtre à effacer');
    await p.selectOption('#vt-periode', 'tout');
    await p.click('[data-vd-vue="apercu"]');
    await controles(p, largeur);
    await p.context().close();
  }
});

test('commandes : une ligne par commande, tri, filtres, panneau de détail, rembourser ouvre la soirée', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(b, largeur);
    await p.click('[data-vt-onglet="commandes"]');
    await p.waitForSelector('[data-vc] [data-vc-ligne]');
    assert.equal(await p.isVisible('#ve-soiree'), false, 'détail de soirée caché sur Commandes');
    assert.deepEqual(await ids(p, '[data-vc-ligne]', 'data-vc-ligne'), ['c1', 'v1', 'c2', 'c3'], 'plus récentes d’abord');
    await p.click('[data-vc-tri="montant"]');
    assert.equal((await ids(p, '[data-vc-ligne]', 'data-vc-ligne'))[0], 'c2', 'plus gros montant');
    await p.selectOption('#vc-code', 'ANA10');
    assert.deepEqual((await ids(p, '[data-vc-ligne]', 'data-vc-ligne')).sort(), ['c1', 'c3']);
    assert.match(await p.textContent('[data-vc-compte]'), /2/);
    await p.selectOption('#vc-code', '');
    await p.selectOption('#vc-scan', 'aucun');
    assert.deepEqual(await ids(p, '[data-vc-ligne]', 'data-vc-ligne'), ['c2']);
    await p.selectOption('#vc-scan', '');
    await p.click('[data-vc-ouvrir="c1"]');
    assert.equal(await p.getAttribute('[data-vc-ligne="c1"]', 'aria-selected'), 'true');
    const detail = await p.textContent('[data-vc-detail]');
    assert.match(detail, /ana@x\.io/); assert.match(detail, /Early/); assert.match(detail, /ANA10/);
    await controles(p, largeur);
    await p.click('[data-vc-rembourser="c1"]');
    assert.equal(await p.getAttribute('[data-vt-onglet="soiree"]', 'aria-selected'), 'true');
    assert.equal(await p.inputValue('#ve-soiree'), 'pt_welcome');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('#/voyages ouvre Ventes sur l’onglet Voyages ; plus de lien Voyages dans le menu', async () => {
  const p = await ouvrirAdmin(b, srv, { routes });
  await p.goto(srv.url + '/admin#/voyages');
  await p.waitForSelector('[data-ve-voyages] [data-resa]');
  assert.equal(await p.locator('.ad-nav a[href="#/voyages"]').count(), 0);
  assert.ok(await p.$('[data-vt]'));
  assert.equal(await p.getAttribute('[data-vt-onglet="voyages"]', 'aria-selected'), 'true', 'onglet Voyages ouvert');
  assert.equal(await p.locator('[data-vd]:visible').count(), 0);
  await p.context().close();
});

test('personnaliser : renommer une colonne, un bloc et une tuile, masquer une tuile ; gardé au rechargement', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(b, largeur);
    await p.click('[data-vt-perso-bt]');
    assert.equal(await p.getAttribute('[data-vt-perso-bt]', 'aria-expanded'), 'true');
    await p.fill('[data-vt-nom="col.soirees.billets"]', 'Tickets');
    await p.fill('[data-vt-nom="bloc.remplissage"]', 'Jauges');
    await p.fill('[data-vt-nom="tuile.billets"]', 'Entrées');
    await p.uncheck('[data-vt-voir="tuile.panier"]');
    await p.uncheck('[data-vt-voir="bloc.chaleur"]');
    await p.click('[data-vd-vue="recap"]');
    assert.match(await p.textContent('[data-vt-t-soirees] thead'), /Tickets/);
    await p.click('[data-vd-vue="remplissage"]');
    assert.match(await p.textContent('[data-vd-remplissage] h3'), /Jauges/);
    await p.click('[data-vd-vue="apercu"]');
    assert.match(await p.textContent('[data-tuile="billets"]'), /Entrées/);
    assert.equal(await p.locator('[data-tuile="panier"]').count(), 0);
    await p.click('[data-vd-vue="ou"]');
    assert.equal(await p.locator('[data-vd-chaleur]').count(), 0);
    await p.reload();
    await p.waitForSelector('[data-vt] [data-tuile="billets"]');
    await p.click('[data-vd-vue="recap"]');
    assert.match(await p.textContent('[data-vt-t-soirees] thead'), /Tickets/, 'gardé au rechargement');
    await p.click('[data-vd-vue="apercu"]');
    assert.equal(await p.locator('[data-tuile="panier"]').count(), 0);
    await p.click('[data-vt-perso-bt]');
    await p.click('[data-vd-vue="recap"]');
    await p.fill('[data-vt-nom="col.soirees.billets"]', '');
    assert.match(await p.textContent('[data-vt-t-soirees] thead'), /Billets/);
    await p.click('[data-vt-perso-reset]');
    await p.click('[data-vd-vue="apercu"]');
    assert.equal(await p.locator('[data-tuile="panier"]').count(), 1);
    await p.click('[data-vd-vue="ou"]');
    assert.equal(await p.locator('[data-vd-chaleur]').count(), 1);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const cibles = await p.$$eval('[data-vt-perso] input, [data-vt-perso] button', l => l.filter(x => x.getClientRects().length).map(x => x.closest('label')?.getBoundingClientRect().height || x.getBoundingClientRect().height).filter(h => h < 44));
    assert.deepEqual(cibles, [], 'cibles 44 px');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});

test('onglet Listes : Get notified et listes d’attente, nombre d’inscrits, e-mails, export CSV ; 375 et 1280', async () => {
  for (const largeur of [1280, 375]) {
    const p = await ouvrir(b, largeur);
    await p.click('[data-vt-onglet="listes"]');
    await p.waitForSelector('[data-ls-liste="notif:paris"]');
    const t = await p.$eval('[data-ls-liste="notif:paris"]', x => x.textContent);
    assert.match(t, /paris/); assert.match(t, /2/);
    assert.match(await p.$eval('[data-ls-liste="attente:dc_boat"]', x => x.textContent), /All White Boat/);
    await p.click('[data-ls-liste="notif:paris"] summary');
    assert.match(await p.$eval('[data-ls-liste="notif:paris"]', x => x.textContent), /ana@x\.io[\s\S]*bo@x\.io/);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-ls-liste="notif:paris"] [data-ls-csv]')]);
    assert.match(dl.suggestedFilename(), /\.csv$/);
    await controles(p, largeur);
    await p.context().close();
  }
});

test('onglet Listes → Groupes : chaque paiement groupé, parts payées, personnes avec e-mail et statut ; 375 et 1280', async () => {
  for (const largeur of [1280, 375]) {
    const p = await ouvrir(b, largeur);
    await p.click('[data-vt-onglet="listes"]');
    await p.waitForSelector('[data-gr-groupe="aaaaaaaaaaaa"]');
    const tete = await p.$eval('[data-gr-groupe="aaaaaaaaaaaa"] summary', x => x.textContent);
    assert.match(tete, /Welcome Party/); assert.match(tete, /1\s*\/\s*3/);
    await p.click('[data-gr-groupe="aaaaaaaaaaaa"] summary');
    const lignes = await p.$$eval('[data-gr-groupe="aaaaaaaaaaaa"] li', l => l.map(x => x.textContent));
    assert.equal(lignes.length, 3);
    assert.match(lignes[0], /Lio[\s\S]*lio@x\.io[\s\S]*(En attente|Waiting)/);
    assert.match(lignes[1], /Ana[\s\S]*(Payé|Paid)/);
    assert.match(lignes[2], /Bob[\s\S]*(Remise en vente|Back on sale)/);
    await controles(p, largeur);
    await p.context().close();
  }
});

test('période choisie gardée : rouverte telle quelle jusqu’au prochain changement ; Effacer la garde', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(b, largeur);
    assert.equal(await p.inputValue('#vt-periode'), 'tout', 'depuis le début la première fois');
    await p.selectOption('#vt-periode', '7j');
    await p.reload();
    await p.waitForSelector('[data-vt] [data-tuile="billets"]');
    assert.equal(await p.inputValue('#vt-periode'), '7j', 'gardée au rechargement');
    assert.match(await p.textContent('[data-tuile="commandes"]'), /2$/, 'commande du jour + voyage d’hier, pas les anciennes');
    await p.selectOption('#vt-type', 'pass');
    await p.click('[data-vt-effacer]');
    assert.equal(await p.inputValue('#vt-periode'), '7j', 'Effacer remet les autres filtres, pas la période');
    assert.equal(await p.inputValue('#vt-type'), '');
    await p.selectOption('#vt-periode', 'perso');
    await p.fill('#vt-du', '2025-01-01'); await p.fill('#vt-au', '2025-12-31');
    await p.reload();
    await p.waitForSelector('[data-vt] [data-tuile="billets"]');
    assert.equal(await p.inputValue('#vt-periode'), 'perso');
    assert.equal(await p.inputValue('#vt-du'), '2025-01-01');
    assert.equal(await p.inputValue('#vt-au'), '2025-12-31');
    await p.selectOption('#vt-periode', 'tout');
    assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
