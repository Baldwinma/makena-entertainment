// Billetterie : devise du paiement par destination (dollars aux États-Unis, marge facultative), sur téléphone et ordinateur.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (s, c) => ({ status: s, contentType: 'application/json', body: JSON.stringify(c) });
const billet = currency => ({ id: 'pt27_welcome_party', name: 'Welcome Party', date: 'June 5, 2027', currency, catalogue: true, enVente: true,
  tiers: [{ id: 'tier_1', name: 'Community Release', defaultPrice: 1500, defaultCapacity: 50, effectivePrice: 1500, effectiveCapacity: 50, hasOverride: false, vendues: 4, active: true, epuisee: false }] });
const routes = (devise = 'eur') => ({
  '**/.netlify/functions/admin-ticket-config': r => r.fulfill(json(200, { tickets: [billet(devise)] })),
  '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
});
const lu = base => JSON.parse(base.m.get('site:paiement-devises').value).regles;

for (const largeur of [360, 1280]) test(`${largeur} px : marge, puis euros pour tous`, async () => {
  const base = baseMemoire(), p = await ouvrirAdmin(b, srv, { largeur, routes: routes(), base });
  await p.goto(srv.url + '/admin#/billets'); await p.waitForSelector('[data-bv-ouvrir]');
  assert.match(await p.textContent('[data-bv-ouvrir]'), /dollars aux États-Unis|dollars in the United States/, 'par défaut');
  await p.click('[data-bv-ouvrir]');
  assert.equal(await p.getAttribute('[data-bv-actif]', 'aria-checked'), 'true');
  await p.fill('[data-bv-marge]', '9'); await p.click('[data-bv-enregistrer]');
  assert.match(await p.textContent('#bv-err'), /0 à 5|0 to 5/);
  await p.fill('[data-bv-marge]', '1,5');
  assert.equal(await p.textContent('#bv-err'), '');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'pas de débordement');
  assert.deepEqual(await p.$$eval('dialog[open] button, dialog[open] input', l => l.filter(x => x.offsetParent && x.getBoundingClientRect().height < 43.9).map(x => x.outerHTML.slice(0, 90))), [], 'cibles de 44 px');
  if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/devise-${largeur}.png` });
  await p.click('[data-bv-enregistrer]');
  await p.waitForFunction(() => /1[.,]5/.test(document.querySelector('[data-bv-ouvrir]')?.textContent || ''));
  assert.deepEqual(lu(base), [{ destination: 'portimao', actif: true, marge: 1.5, billets: ['pt27_welcome_party'] }]);
  await p.click('[data-bv-ouvrir]'); await p.click('[data-bv-actif]'); await p.click('[data-bv-enregistrer]');
  await p.waitForFunction(() => /Euros pour tous|Euros for everyone/.test(document.querySelector('[data-bv-ouvrir]')?.textContent || ''));
  assert.equal(lu(base)[0].actif, false);
  assert.deepEqual(p.errs, []);
});

test('destination en dollars : aucune ligne', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: routes('usd'), base: baseMemoire() });
  await p.goto(srv.url + '/admin#/billets'); await p.waitForSelector('[data-bp-carte]');
  assert.equal(await p.$('[data-bv-ouvrir]'), null);
});
