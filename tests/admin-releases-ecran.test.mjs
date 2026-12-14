// Écran Billets : releases d'un billet du catalogue (Welcome Party…) renommées, retirées, rétablies, ajoutées, puis enregistrées.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
const palier = (id, name, prix, cap = 100) => ({ id, name, defaultPrice: prix, defaultCapacity: cap, effectivePrice: prix, effectiveCapacity: cap, hasOverride: false });
const TICKETS = [{ id: 'pt27_welcome_party', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', catalogue: true,
  retirees: [{ id: 'tier_6', name: 'Final Release' }], tiers: [palier('tier_1', 'Community Release', 1500), palier('tier_2', 'Early Bird', 2000)] }];

for (const largeur of [375, 1280]) test(`${largeur} px : modifier les releases d’un billet du catalogue`, async () => {
  const posts = [];
  const p = await ouvrirAdmin(b, srv, { largeur, routes: {
    '**/.netlify/functions/admin-ticket-config': r => {
      if (r.request().method() === 'GET') return r.fulfill(json(200, { tickets: TICKETS }));
      posts.push(JSON.parse(r.request().postData())); return r.fulfill(json(200, { ok: true }));
    },
    '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
  } });
  p.on('dialog', d => d.accept());
  await p.goto(srv.url + '/admin#/billets');
  const bloc = p.locator('[data-releases="pt27_welcome_party"]');
  await bloc.locator('summary').first().click();
  const noms = bloc.locator('[data-rel-nom]');
  assert.equal(await noms.count(), 2);
  await noms.nth(0).fill('Community');
  await bloc.locator('[data-rel-retirer]').nth(1).click();
  assert.equal(await noms.count(), 1);
  await bloc.locator('[data-rel-retablir="tier_6"]').click();
  await bloc.locator('[data-rel-ajouter]').click();
  const der = bloc.locator('[data-rel-ligne]').last();
  await der.locator('[data-rel-nom]').fill('Last Call');
  await der.locator('[data-rel-prix]').fill('60');
  await der.locator('[data-rel-places]').fill('50');
  const tailles = await bloc.evaluate(x => [...x.querySelectorAll('input')].map(i => parseFloat(getComputedStyle(i).fontSize)));
  assert.ok(tailles.every(t => t >= 16), 'champs ≥ 16 px');
  const petits = await bloc.evaluate(x => [...x.querySelectorAll('button')].filter(c => c.offsetParent && c.getBoundingClientRect().height < 44).length);
  assert.equal(petits, 0, 'boutons ≥ 44 px');
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(ov, 0, 'pas de débordement');
  if (largeur === 375) await bloc.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/releases-375.png' });
  await bloc.locator('[data-rel-enregistrer]').click();
  await p.waitForFunction(() => true); await p.waitForTimeout(400);
  assert.deepEqual(posts.at(-1), { action: 'releases', ticketId: 'pt27_welcome_party', releases: [
    { id: 'tier_1', nom: 'Community' }, { id: 'tier_6', nom: 'Final Release' }, { nom: 'Last Call', prix: 6000, capacite: 50 }] });
  await p.context().close();
});

test('nom vide : erreur sous le champ, rien envoyé', async () => {
  const posts = [];
  const p = await ouvrirAdmin(b, srv, { routes: {
    '**/.netlify/functions/admin-ticket-config': r => { if (r.request().method() === 'GET') return r.fulfill(json(200, { tickets: TICKETS })); posts.push(1); return r.fulfill(json(200, { ok: true })); },
    '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
  } });
  await p.goto(srv.url + '/admin#/billets');
  const bloc = p.locator('[data-releases="pt27_welcome_party"]');
  await bloc.locator('summary').first().click();
  await bloc.locator('[data-rel-nom]').first().fill('');
  await bloc.locator('[data-rel-enregistrer]').click();
  await p.waitForTimeout(200);
  assert.equal(posts.length, 0);
  assert.match(await bloc.locator('[data-rel-err]').textContent(), /nom|name/i);
  await p.context().close();
});
