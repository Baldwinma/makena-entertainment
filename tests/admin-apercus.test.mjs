// Vue d'ensemble en tête de chaque écran de l'admin (Pages, Billets, Voyages, Ambassadeurs, Scan, Comptes) :
// chiffres tirés des données déjà chargées par l'écran, avant le détail ; rendu vérifié à 375 et 1280 px.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const LARGEURS = [375, 1280];

/** Vue d'ensemble avant le détail, pas de débordement, aucun texte sous 12 px, cibles d'au moins 44 px. */
async function verifierRendu(p, largeur, detail) {
  const ordre = await p.evaluate(s => { const a = document.querySelector('[data-apercu]'), d = document.querySelector(s); return !!(a && d && (a.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING)); }, detail);
  assert.ok(ordre, 'la vue d’ensemble vient avant le détail à ' + largeur);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement à ' + largeur);
  const petits = await p.evaluate(() => [...document.querySelectorAll('main *')].filter(x => x.childElementCount === 0 && x.textContent.trim() && x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12).map(x => x.textContent.trim()));
  assert.deepEqual(petits, [], 'aucun texte sous 12 px à ' + largeur);
  const cibles = await p.evaluate(() => [...document.querySelectorAll('[data-apercu] a, [data-apercu] button, [data-apercu] summary')].filter(x => x.getClientRects().length).map(x => x.getBoundingClientRect().height));
  assert.ok(cibles.every(h => h >= 44), 'cibles de 44 px au moins : ' + cibles.join(', '));
  assert.deepEqual(p.errs, []);
}
const tuile = (p, cle) => p.textContent(`[data-apercu] [data-tuile="${cle}"]`);

test('Pages : nombre de pages par statut et dernières modifications, avant la liste', async () => {
  const LISTE = { versionIndex: 'v1', pages: [
    { id: 'accueil', modele: 'accueil', chemin: '/', titre: 'Accueil', statut: 'publie', brouillon: false, maj: '2026-12-10T10:00:00Z', par: 'lea' },
    { id: 'brunch', modele: 'soiree', chemin: '/brunch', titre: 'Sunset Brunch', statut: 'brouillon', brouillon: false, maj: '2026-12-12T10:00:00Z', par: 'ama' },
    { id: 'boat', modele: 'soiree', chemin: '/boat', titre: 'Boat Party', statut: 'publie', brouillon: true, maj: '2026-12-13T10:00:00Z', par: 'lea' },
    { id: 'vieux', modele: 'soiree', chemin: '/vieux', titre: 'Ancienne', statut: 'archive', brouillon: false, maj: null, par: null },
    { id: 'commun', modele: 'commun', chemin: null, titre: 'Commun', statut: 'publie', brouillon: false, maj: null, par: null },
  ] };
  for (const largeur of LARGEURS) {
    const p = await ouvrirAdmin(b, srv, { largeur, api: q => (/action=liste/.test(q.url()) ? json(200, LISTE) : null) });
    await p.goto(srv.url + '/admin#/');
    await p.waitForSelector('[data-apercu="pages"] [data-tuile="pages"]');
    assert.match(await tuile(p, 'pages'), /4/);
    assert.match(await tuile(p, 'publie'), /2/);
    assert.match(await tuile(p, 'brouillon'), /1/);
    assert.match(await tuile(p, 'attente'), /1/);
    assert.match(await tuile(p, 'archive'), /1/);
    const recents = await p.$$eval('[data-apercu] [data-recente]', l => l.map(a => a.getAttribute('href')));
    assert.deepEqual(recents, ['#/page/boat', '#/page/brunch', '#/page/accueil'], 'les plus récentes d’abord, sans les pages jamais modifiées');
    await verifierRendu(p, largeur, '.ad-table--pages');
    await p.context().close();
  }
});

test('Billets : soirées, prix modifiés et places prévues, avant les prix', async () => {
  const CONFIG = { tickets: [
    { id: 't1', name: 'Boat Party', date: 'Sept 5', currency: 'usd', tiers: [
      { id: 'ga', name: 'GA', defaultPrice: 5000, effectivePrice: 6000, defaultCapacity: 100, effectiveCapacity: 120, hasOverride: true },
      { id: 'vip', name: 'VIP', defaultPrice: 9000, effectivePrice: 9000, defaultCapacity: null, effectiveCapacity: null, hasOverride: false }] },
    { id: 't2', name: 'Brunch', date: 'June 12', currency: 'usd', tiers: [{ id: 'ga', name: 'GA', defaultPrice: 4000, effectivePrice: 4000, defaultCapacity: 50, effectiveCapacity: 50, hasOverride: false }] },
  ] };
  for (const largeur of LARGEURS) {
    const p = await ouvrirAdmin(b, srv, { largeur, routes: {
      '**/.netlify/functions/admin-ticket-config': r => r.fulfill(json(200, CONFIG)),
      '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
      '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
    } });
    await p.goto(srv.url + '/admin#/billets');
    await p.waitForSelector('[data-apercu="billets"] [data-tuile="soirees"]');
    assert.match(await tuile(p, 'soirees'), /2/);
    assert.match(await tuile(p, 'soirees'), /3 paliers|3 tiers/);
    assert.match(await tuile(p, 'modifies'), /1/);
    assert.match(await tuile(p, 'places'), /170/);
    assert.match(await tuile(p, 'places'), /1 palier sans limite|1 tier with no limit/);
    await verifierRendu(p, largeur, '#sec-1');
    await p.context().close();
  }
});

test('Billets : sans configuration lisible, pas de vue d’ensemble inventée', async () => {
  const p = await ouvrirAdmin(b, srv, { routes: { '**/.netlify/functions/admin-ticket-config': r => r.fulfill(json(500, { error: 'x' })) } });
  await p.goto(srv.url + '/admin#/billets');
  await p.waitForSelector('#sec-1');
  assert.equal(await p.locator('[data-apercu]').count(), 0);
  await p.context().close();
});

const VIEUX = '2026-01-01T10:00:00Z';
const RESAS = [
  { id: 'b1', booking_ref: 'MK-PC-0001', trip_id: 'PC2026', room_type: 'double', guest_count: 2, price_per_person: 150000, payment_status: 'paid', deposit_total: 50000, primary_first_name: 'Ama', primary_email: 'ama@x.com', created_at: VIEUX, guests: [] },
  { id: 'b2', booking_ref: 'MK-PC-0002', trip_id: 'PC2026', room_type: 'single', guest_count: 1, price_per_person: 200000, payment_status: 'pending', primary_first_name: 'Kojo', primary_email: 'kojo@x.com', created_at: VIEUX, guests: [] },
  { id: 'b3', booking_ref: 'MK-PC-0003', trip_id: 'PC2026', room_type: 'triple', guest_count: 3, price_per_person: 100000, payment_status: 'paid', deposit_total: 100000, balance_payment_status: 'paid', balance_paid_total: 200000, primary_first_name: 'Efua', primary_email: 'efua@x.com', created_at: VIEUX, guests: [] },
  { id: 'b4', booking_ref: 'MK-AS-0001', trip_id: 'AS2027', room_type: 'shared', guest_count: 1, price_per_person: 100000, payment_status: 'paid', deposit_total: 30000, primary_first_name: 'Yaw', primary_email: 'yaw@x.com', created_at: VIEUX, guests: [] },
];

test('Voyages : réservations, encaissé, reste à encaisser et classement par séjour qui filtre la liste', async () => {
  for (const largeur of LARGEURS) {
    const p = await ouvrirAdmin(b, srv, { largeur, routes: {
      '**/.netlify/functions/admin-trip-bookings': r => r.fulfill(json(200, { bookings: RESAS })),
      '**/.netlify/functions/admin-send-reminder': r => r.fulfill(json(200, { bookings: [] })),
      '**/.netlify/functions/admin-trip-blast': r => r.fulfill(json(200, { contacts: [] })),
    } });
    await p.goto(srv.url + '/admin#/voyages');
    await p.waitForSelector('[data-apercu="voyages"] [data-tuile="resas"]');
    assert.match(await tuile(p, 'resas'), /4/);
    assert.match(await tuile(p, 'resas'), /7 pers|7 ppl/);
    assert.match(await tuile(p, 'payees'), /3/);
    assert.match(await tuile(p, 'attente'), /1/);
    assert.match(await tuile(p, 'encaisse'), /\$3,800\.00/);
    assert.match(await tuile(p, 'encaisse'), /\$1,800\.00/, 'acomptes en sous-titre');
    assert.match(await tuile(p, 'reste'), /\$3,200\.00/);
    const noms = await p.$$eval('[data-apercu] .ad-classement-nom', l => l.map(x => x.textContent));
    assert.deepEqual(noms, ['Punta Cana 2026', 'Afriskii 2027']);
    await verifierRendu(p, largeur, '[data-vo-liste]');
    await p.click('[data-apercu] [data-classement-voir="AS2027"]');
    assert.equal(await p.inputValue('#vo-sejour'), 'AS2027');
    assert.equal(await p.locator('[data-resa]').count(), 1);
    await p.context().close();
  }
});

const AMB = [
  { id: 'a1', first_name: 'Ama', email: 'ama@x.com', status: 'pending', tier: 'scout', tickets_sold: 0, commission_earned_cents: 0, total_revenue_cents: 0, sales: [] },
  { id: 'a2', first_name: 'Kofi', last_name: 'M', email: 'kofi@x.com', status: 'approved', discount_code: 'KOFI10', tier: 'scout', tickets_sold: 4, commission_earned_cents: 1600, total_revenue_cents: 32000, sales: [] },
  { id: 'a3', first_name: 'Efua', last_name: 'K', email: 'efua@x.com', status: 'approved', discount_code: 'EFUA', tier: 'elite', tickets_sold: 6, commission_earned_cents: 2500, total_revenue_cents: 50000, sales: [] },
  { id: 'a4', first_name: 'Yaw', email: 'yaw@x.com', status: 'rejected', tier: 'scout', tickets_sold: 0, commission_earned_cents: 0, total_revenue_cents: 0, sales: [] },
];

test('Ambassadeurs : approuvés, en attente, billets, ventes, commissions et classement ; la vue reste sur « Tous » quand on filtre', async () => {
  for (const largeur of LARGEURS) {
    const gets = [];
    const p = await ouvrirAdmin(b, srv, { largeur, routes: {
      '**/.netlify/functions/admin-ambassadors*': r => { gets.push(r.request().url()); const st = new URL(r.request().url()).searchParams.get('status'); return r.fulfill(json(200, { ambassadors: st ? AMB.filter(a => a.status === st) : AMB })); },
    } });
    await p.goto(srv.url + '/admin#/ambassadeurs');
    await p.waitForSelector('[data-apercu="ambassadeurs"] [data-tuile="approuves"]');
    assert.match(await tuile(p, 'approuves'), /2/);
    assert.match(await tuile(p, 'attente'), /1/);
    assert.match(await tuile(p, 'billets'), /10/);
    assert.match(await tuile(p, 'ventes'), /\$820\.00/);
    assert.match(await tuile(p, 'commissions'), /\$41\.00/);
    const noms = await p.$$eval('[data-apercu] .ad-classement-nom', l => l.map(x => x.textContent));
    assert.deepEqual(noms, ['Efua K', 'Kofi M'], 'approuvés seulement, meilleures ventes d’abord');
    await verifierRendu(p, largeur, '[data-am-liste]');
    await p.click('[data-apercu] [data-classement-voir="a3"]');
    assert.equal(await p.getAttribute('[data-amb="a3"]', 'open'), '');
    await p.selectOption('#am-statut', 'pending');
    await p.waitForFunction(() => !document.querySelector('[data-amb="a3"]'));
    assert.match(gets.at(-1), /status=pending/, 'le filtre interroge toujours la fonction avec status');
    assert.match(await tuile(p, 'approuves'), /2/, 'la vue d’ensemble compte toujours tous les ambassadeurs');
    await p.context().close();
  }
});

test('Scan : entrés, restants et billets de la soirée choisie, avant le poste de scan', async () => {
  const EVENTS = { events: [{ id: 'e1', name: 'Welcome Party', date: 'Sept 3', totalTickets: 80, checkedInTickets: 12 }, { id: 'e2', name: 'Brunch', totalTickets: 5, checkedInTickets: 0 }], attendees: [], recentScans: [] };
  for (const largeur of LARGEURS) {
    const p = await ouvrirAdmin(b, srv, { largeur, routes: { '**/.netlify/functions/admin-events': r => r.fulfill(json(200, EVENTS)) } });
    await p.goto(srv.url + '/admin#/scan');
    await p.waitForSelector('#sc-soiree option[value="Welcome Party"]', { state: 'attached' });
    assert.equal(await p.isVisible('[data-apercu="scan"]'), false, 'rien à montrer sans soirée choisie');
    await p.selectOption('#sc-soiree', 'Welcome Party');
    await p.waitForSelector('[data-apercu="scan"] [data-tuile="entres"]');
    assert.match(await tuile(p, 'entres'), /12/);
    assert.match(await tuile(p, 'entres'), /15 %|15%/);
    assert.match(await tuile(p, 'restants'), /68/);
    assert.match(await tuile(p, 'billets'), /80/);
    await verifierRendu(p, largeur, '.ad-sc-poste');
    await p.context().close();
  }
});

test('Comptes : comptes actifs et nombre par rôle, avant le tableau', async () => {
  const COMPTES = { version: 'v1', comptes: [
    { nom: 'patron', role: 'proprietaire', env: true },
    { nom: 'lea', role: 'proprietaire', actif: true },
    { nom: 'ama', role: 'editeur', actif: true, par: 'lea' },
    { nom: 'yaw', role: 'accueil', actif: false, par: 'lea' },
  ] };
  for (const largeur of LARGEURS) {
    const p = await ouvrirAdmin(b, srv, { largeur, api: q => (/action=comptes/.test(q.url()) ? json(200, COMPTES) : null) });
    await p.goto(srv.url + '/admin#/comptes');
    await p.waitForSelector('[data-apercu="comptes"] [data-tuile="actifs"]');
    assert.match(await tuile(p, 'actifs'), /3/);
    assert.match(await tuile(p, 'actifs'), /1 désactivé|1 disabled/);
    assert.match(await tuile(p, 'proprietaire'), /2/);
    assert.match(await tuile(p, 'editeur'), /1/);
    assert.match(await tuile(p, 'accueil'), /0/, 'un compte désactivé ne compte pas dans son rôle');
    await verifierRendu(p, largeur, '.ad-table');
    await p.context().close();
  }
});
