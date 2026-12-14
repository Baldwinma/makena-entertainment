// Tête de chaque écran de l'admin, propre à son usage : Pages = à publier ; Voyages = paiements par séjour ;
// Ambassadeurs = candidatures à traiter + classement ; Scan = un compteur dans le poste ; Billets, Comptes, Réglages = rien.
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

test('Pages : seulement ce qui attend d’être publié (brouillons, modifs non publiées), récentes d’abord, avant la liste', async () => {
  const LISTE = { versionIndex: 'v1', pages: [
    { id: 'accueil', modele: 'accueil', chemin: '/', titre: 'Accueil', statut: 'publie', brouillon: false, maj: '2026-12-10T10:00:00Z', par: 'lea' },
    { id: 'brunch', modele: 'soiree', chemin: '/brunch', titre: 'Sunset Brunch', statut: 'brouillon', brouillon: false, maj: '2026-12-12T10:00:00Z', par: 'ama' },
    { id: 'boat', modele: 'soiree', chemin: '/boat', titre: 'Boat Party', statut: 'publie', brouillon: true, maj: '2026-12-13T10:00:00Z', par: 'lea' },
    { id: 'vieux', modele: 'soiree', chemin: '/vieux', titre: 'Ancienne', statut: 'archive', brouillon: true, maj: null, par: null },
    { id: 'commun', modele: 'commun', chemin: null, titre: 'Commun', statut: 'publie', brouillon: false, maj: null, par: null },
  ] };
  for (const largeur of LARGEURS) {
    const p = await ouvrirAdmin(b, srv, { largeur, api: q => (/action=liste/.test(q.url()) ? json(200, LISTE) : null) });
    await p.goto(srv.url + '/admin#/');
    await p.waitForSelector('[data-apercu="pages"] [data-a-publier]');
    assert.equal(await p.locator('[data-tuile]').count(), 0, 'pas de compteurs : la liste les montre déjà');
    const liens = await p.$$eval('[data-apercu] [data-a-publier]', l => l.map(a => a.getAttribute('href')));
    assert.deepEqual(liens, ['#/page/boat', '#/page/brunch'], 'archivées et pages publiées exclues, plus récentes d’abord');
    assert.match(await p.textContent('[data-a-publier="boat"]'), /non publi|unpublished/i);
    assert.match(await p.textContent('[data-a-publier="brunch"]'), /Brouillon|Draft/);
    await verifierRendu(p, largeur, '.ad-table--pages');
    await p.context().close();
  }
});

test('Pages : tout est publié → rien en tête de page', async () => {
  const LISTE = { versionIndex: 'v1', pages: [{ id: 'accueil', modele: 'accueil', chemin: '/', titre: 'Accueil', statut: 'publie', brouillon: false, maj: '2026-12-10T10:00:00Z', par: 'lea' }] };
  const p = await ouvrirAdmin(b, srv, { api: q => (/action=liste/.test(q.url()) ? json(200, LISTE) : null) });
  await p.goto(srv.url + '/admin#/');
  await p.waitForSelector('.ad-table--pages');
  assert.equal(await p.locator('[data-apercu]').count(), 0);
  await p.context().close();
});

test('Billets : pas de vue d’ensemble, les prix viennent en premier', async () => {
  const CONFIG = { tickets: [{ id: 't1', name: 'Boat Party', date: 'Sept 5', currency: 'usd', tiers: [
    { id: 'ga', name: 'GA', defaultPrice: 5000, effectivePrice: 6000, defaultCapacity: 100, effectiveCapacity: 120, hasOverride: true }] }] };
  const p = await ouvrirAdmin(b, srv, { routes: {
    '**/.netlify/functions/admin-ticket-config': r => r.fulfill(json(200, CONFIG)),
    '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
  } });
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

test('Voyages : encaissé et à encaisser par séjour (barre), total en une ligne ; un séjour filtre la liste', async () => {
  for (const largeur of LARGEURS) {
    const p = await ouvrirAdmin(b, srv, { largeur, routes: {
      '**/.netlify/functions/admin-trip-bookings': r => r.fulfill(json(200, { bookings: RESAS })),
      '**/.netlify/functions/admin-send-reminder': r => r.fulfill(json(200, { bookings: [] })),
      '**/.netlify/functions/admin-trip-blast': r => r.fulfill(json(200, { contacts: [] })),
    } });
    await p.goto(srv.url + '/admin#/voyages');
    await p.waitForSelector('[data-apercu="voyages"] [data-sejour="PC2026"]');
    assert.equal(await p.locator('[data-tuile]').count(), 0, 'pas de rangée de compteurs');
    const total = await p.textContent('[data-apercu] [data-vo-total]');
    assert.match(total, /\$3,800\.00/); assert.match(total, /\$3,200\.00/); assert.match(total, /1 non payée|1 unpaid/);
    const pc = await p.textContent('[data-sejour="PC2026"]');
    assert.match(pc, /\$3,500\.00/); assert.match(pc, /\$2,500\.00/); assert.match(pc, /6 pers|6 ppl/);
    assert.match(await p.textContent('[data-sejour="AS2027"]'), /\$700\.00/);
    const part = await p.$eval('[data-sejour="PC2026"] .ad-paie-barre i', i => parseFloat(i.style.width));
    assert.ok(Math.abs(part - 58) <= 1, 'part encaissée : ' + part);
    await verifierRendu(p, largeur, '[data-vo-liste]');
    await p.click('[data-apercu] [data-sejour="AS2027"]');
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

test('Ambassadeurs : candidatures en attente à traiter, puis classement des ventes avec les totaux ; le bouton filtre la liste', async () => {
  for (const largeur of LARGEURS) {
    const gets = [];
    const p = await ouvrirAdmin(b, srv, { largeur, routes: {
      '**/.netlify/functions/admin-ambassadors*': r => { gets.push(r.request().url()); const st = new URL(r.request().url()).searchParams.get('status'); return r.fulfill(json(200, { ambassadors: st ? AMB.filter(a => a.status === st) : AMB })); },
    } });
    await p.goto(srv.url + '/admin#/ambassadeurs');
    await p.waitForSelector('[data-apercu="ambassadeurs"] [data-am-attente]');
    assert.equal(await p.locator('[data-tuile]').count(), 0);
    assert.match(await p.textContent('[data-am-attente]'), /1 candidature|1 application/);
    const tot = await p.textContent('[data-am-total]');
    assert.match(tot, /10/); assert.match(tot, /\$820\.00/); assert.match(tot, /\$41\.00/);
    const noms = await p.$$eval('[data-apercu] .ad-classement-nom', l => l.map(x => x.textContent));
    assert.deepEqual(noms, ['Efua K', 'Kofi M'], 'approuvés seulement, meilleures ventes d’abord');
    await verifierRendu(p, largeur, '[data-am-liste]');
    await p.click('[data-apercu] [data-classement-voir="a3"]');
    assert.equal(await p.getAttribute('[data-amb="a3"]', 'open'), '');
    await p.click('[data-am-attente]');
    await p.waitForFunction(() => !document.querySelector('[data-amb="a3"]'));
    assert.equal(await p.inputValue('#am-statut'), 'pending');
    assert.match(gets.at(-1), /status=pending/);
    assert.match(await p.textContent('[data-am-total]'), /\$820\.00/, 'les totaux comptent toujours tout le monde');
    await p.context().close();
  }
});

test('Ambassadeurs : aucune candidature en attente → pas d’alerte', async () => {
  const p = await ouvrirAdmin(b, srv, { routes: { '**/.netlify/functions/admin-ambassadors*': r => r.fulfill(json(200, { ambassadors: AMB.filter(a => a.status !== 'pending') })) } });
  await p.goto(srv.url + '/admin#/ambassadeurs');
  await p.waitForSelector('[data-am-liste]');
  assert.equal(await p.locator('[data-am-attente]').count(), 0);
  await p.context().close();
});

test('Scan : un seul compteur « entrés sur billets » dans le poste de scan, au-dessus de la barre', async () => {
  const EVENTS = { events: [{ id: 'e1', name: 'Welcome Party', date: 'Sept 3', totalTickets: 80, checkedInTickets: 12 }, { id: 'e2', name: 'Brunch', totalTickets: 5, checkedInTickets: 0 }], attendees: [], recentScans: [] };
  for (const largeur of LARGEURS) {
    const p = await ouvrirAdmin(b, srv, { largeur, routes: { '**/.netlify/functions/admin-events': r => r.fulfill(json(200, EVENTS)) } });
    await p.goto(srv.url + '/admin#/scan');
    await p.waitForSelector('#sc-soiree option[value="Welcome Party"]', { state: 'attached' });
    assert.equal(await p.isVisible('[data-sc-compte]'), false, 'rien à montrer sans soirée choisie');
    await p.selectOption('#sc-soiree', 'Welcome Party');
    await p.waitForSelector('[data-sc-compte] .ad-sc-n');
    assert.equal(await p.locator('[data-apercu], [data-tuile]').count(), 0, 'pas de rangée de tuiles');
    assert.equal(await p.textContent('[data-sc-compte] .ad-sc-n'), '12');
    const c = await p.textContent('[data-sc-compte]');
    assert.match(c, /80/); assert.match(c, /68/);
    assert.ok(await p.evaluate(() => { const a = document.querySelector('[data-sc-compte]'), d = document.querySelector('.ad-sc-barre-v'); return a.closest('.ad-sc-poste') && (a.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING); }), 'dans le poste, avant la barre');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const n = await p.$eval('[data-sc-compte] .ad-sc-n', x => parseFloat(getComputedStyle(x).fontSize));
    assert.ok(n >= 28, 'gros chiffre lisible de loin : ' + n);
    await p.context().close();
  }
});

test('Comptes et Réglages : pas de vue d’ensemble', async () => {
  const COMPTES = { version: 'v1', comptes: [{ nom: 'patron', role: 'proprietaire', env: true }, { nom: 'ama', role: 'editeur', actif: true, par: 'lea' }] };
  const p = await ouvrirAdmin(b, srv, { api: q => (/action=comptes/.test(q.url()) ? json(200, COMPTES) : null) });
  await p.goto(srv.url + '/admin#/comptes');
  await p.waitForSelector('.ad-table');
  assert.equal(await p.locator('[data-apercu]').count(), 0);
  await p.context().close();
});
