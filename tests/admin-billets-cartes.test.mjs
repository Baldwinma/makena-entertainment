// Billets et prix : une carte par soirée (release en cours, prix, jauge), À venir / Archivés, clic = liste + panneau d'édition.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, ouvrirSoiree } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (s, c) => ({ status: s, contentType: 'application/json', body: JSON.stringify(c) });
const T = (id, name, prix, cap, v, a, e) => ({ id, name, defaultPrice: prix, defaultCapacity: cap, effectivePrice: prix, effectiveCapacity: cap, hasOverride: false, vendues: v, active: a, epuisee: e });
const TICKETS = [
  { id: 'pt27_welcome_party', name: 'Welcome Party', date: 'June 5, 2099', currency: 'eur', catalogue: true, retirees: [], enVente: true, fermee: false,
    tiers: [T('tier_1', 'Community Release', 1500, 20, 20, false, true), T('tier_2', 'Early Bird', 2000, 40, 10, true, false), T('tier_3', 'First Release', 2500, 80, 0, false, false)] },
  { id: 'pt27_boat_party', name: 'Boat Party', date: 'June 6, 2099', currency: 'eur', tiers: [T('tier_1', 'Early Bird', 4500, null, 3, true, false)], enVente: true },
  { id: 'welcome_party', name: 'Welcome Party 2026', date: 'June 5, 2026', currency: 'eur', tiers: [T('tier_1', 'Release 1', 1500, 100, null, false, false)], enVente: false, fermee: true },
];

for (const largeur of [375, 1280]) test(`${largeur} px : cartes, archives à part, panneau d'édition avec ventes par release`, async () => {
  const p = await ouvrirAdmin(b, srv, { largeur, routes: {
    '**/.netlify/functions/admin-ticket-config': r => r.fulfill(json(200, { tickets: TICKETS })),
    '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
    '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
  } });
  await p.goto(srv.url + '/admin#/billets');
  await p.waitForSelector('[data-bp-carte]');
  const visibles = () => p.$$eval('[data-bp-carte]', l => l.filter(x => x.offsetParent).map(x => x.dataset.bpCarte));
  assert.deepEqual(await visibles(), ['pt27_welcome_party', 'pt27_boat_party'], 'soirée passée hors de « À venir »');
  const carte = '[data-bp-carte="pt27_welcome_party"]';
  const texte = await p.textContent(carte);
  assert.match(texte, /Early Bird/);
  assert.match(texte, /2\/3/);
  assert.match(texte, /25 %|25%/, 'part vendue de la release en cours');
  assert.match(await p.textContent('[data-bp-carte="pt27_boat_party"]'), /illimitées|Unlimited/);
  await p.click('[data-bp-onglet="archives"]');
  assert.deepEqual(await visibles(), ['welcome_party']);
  await p.click('[data-bp-onglet="avenir"]');

  await ouvrirSoiree(p, 'pt27_welcome_party');
  assert.equal(await p.isVisible('[data-bp-vue="cartes"]'), false);
  const vendues = await p.$$eval('[data-bp-panneau] [data-vendues]', l => l.map(x => x.textContent));
  assert.match(vendues[0], /20.*(Épuisée|Sold out)/);
  assert.match(vendues[1], /10.*(En cours|Current)/);
  assert.match(vendues[2], /0.*(À venir|Upcoming)/);
  assert.match(await p.getAttribute('[data-bp-renommer]', 'href'), /#\/page\/portimao$/, 'nom changé dans la page de la destination');
  assert.ok((await p.$eval('[data-bp-renommer]', a => a.getBoundingClientRect().height)) >= 44);
  if (largeur >= 900) {
    await p.click('[data-bp-item="pt27_boat_party"]');
    await p.waitForSelector('[data-bp-panneau="pt27_boat_party"]');
  }
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'pas de débordement');
  await p.click('[data-bp-retour]');
  assert.equal(await p.isVisible('[data-bp-vue="cartes"]'), true);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
