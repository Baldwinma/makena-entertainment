// Revue finale : un écran lent ne doit jamais s'afficher par-dessus l'écran suivant ; montants des séjours payés en une fois ;
// délai avant « complet » d'au moins 1 h (0 serait lu comme 24 h par tier-availability).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { comptes } from '../assets/admin/voyages.js';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = c => ({ contentType: 'application/json', body: JSON.stringify(c) });
const lent = (c, ms = 700) => async r => { await new Promise(x => setTimeout(x, ms)); r.fulfill(json(c)).catch(() => {}); };

test('séjour payé en une fois : pas d’acompte compté en plus du paiement complet', () => {
  const b = { payment_type: 'full', payment_status: 'paid', balance_payment_status: 'paid', deposit_total: 50000, balance_paid_total: 310000, price_per_person: 150000, guest_count: 2 };
  const c = comptes(b);
  assert.equal(c.acompte, 0);
  assert.equal(c.paye, 310000);
  assert.equal(c.reste, 0);
});

test('écran lent puis navigation : l’écran suivant reste affiché (Voyages, Scan, Ambassadeurs)', async () => {
  for (const [lentHash, motifs, marque] of [
    ['#/voyages', { '**/.netlify/functions/admin-trip-bookings': lent({ bookings: [{ id: 'b1', booking_ref: 'MK-1', payment_status: 'pending', guests: [] }] }), '**/.netlify/functions/admin-send-reminder': lent({ bookings: [] }), '**/.netlify/functions/admin-trip-blast': lent({ contacts: [] }) }, '[data-resa]'],
    ['#/scan', { '**/.netlify/functions/admin-events': lent({ events: [{ id: 'e', name: 'E', totalTickets: 1, checkedInTickets: 0 }], attendees: [], recentScans: [] }) }, '#sc-code'],
    ['#/ambassadeurs', { '**/.netlify/functions/admin-ambassadors*': lent({ ambassadors: [{ id: 'a1', first_name: 'A', status: 'pending', sales: [] }] }) }, '[data-amb]'],
  ]) {
    const p = await ouvrirAdmin(b, srv, { routes: motifs });
    await p.waitForSelector('[data-ad-ligne="accueil"]');
    await p.evaluate(h => { location.hash = h; }, lentHash);
    await p.waitForTimeout(100);
    await p.evaluate(() => { location.hash = '#/comptes'; });
    await p.waitForTimeout(1200);
    assert.equal(await p.locator(marque).count(), 0, lentHash + ' ne doit pas recouvrir Comptes');
    assert.equal(await p.locator('#cp-nom, [data-cp-liste], h1').first().count(), 1);
    assert.doesNotMatch(await p.textContent('h1'), /Scan|Voyage|Trip|Ambassad/);
    await p.context().close();
  }
});

test('filtre Ambassadeurs changé vite : seule la dernière réponse s’affiche', async () => {
  const p = await ouvrirAdmin(b, srv, { routes: {
    '**/.netlify/functions/admin-ambassadors*': async r => {
      const st = new URL(r.request().url()).searchParams.get('status') || '';
      await new Promise(x => setTimeout(x, st === 'pending' ? 800 : 50));
      r.fulfill(json({ ambassadors: [{ id: 'x-' + (st || 'tous'), first_name: st || 'tous', status: st || 'approved', sales: [] }] })).catch(() => {});
    },
  } });
  await p.goto(srv.url + '/admin#/ambassadeurs');
  await p.waitForSelector('#am-statut');
  await p.selectOption('#am-statut', 'pending');
  await p.waitForTimeout(100);
  await p.selectOption('#am-statut', 'rejected');
  await p.waitForTimeout(1200);
  assert.deepEqual(await p.$$eval('[data-amb]', l => l.map(x => x.dataset.amb)), ['x-rejected']);
  assert.equal(await p.inputValue('#am-statut'), 'rejected');
  await p.context().close();
});

test('délai avant « complet » : 0 refusé (au moins 1 heure)', async () => {
  const posts = [];
  const p = await ouvrirAdmin(b, srv, { routes: {
    '**/.netlify/functions/admin-ticket-config': r => r.fulfill(json({ tickets: [] })),
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json({ events: [] })),
    '**/.netlify/functions/admin-settings': r => { if (r.request().method() === 'POST') posts.push(1); r.fulfill(json({ settings: [] })); },
  } });
  await p.goto(srv.url + '/admin#/billets');
  await p.waitForSelector('#bi-delai');
  await p.fill('#bi-delai', '0');
  await p.click('[data-bi-delai]');
  assert.match(await p.textContent('#bi-delai-err'), /1/);
  assert.equal(posts.length, 0);
  await p.context().close();
});
