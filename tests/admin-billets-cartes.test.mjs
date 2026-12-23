// Billets et prix : une ligne par soirée (phase en cours, prix, places restantes, escalier), archives à part, clic = panneau.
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
  assert.match(texte, /20\s€|€20/, 'prix de la phase en cours');
  assert.match(texte, /encore 30|30 left/, 'places restantes de la phase en cours');
  assert.deepEqual(await p.$$eval(`${carte} .bl-esc i`, l => l.map(x => [parseFloat(x.style.height), x.style.getPropertyValue('--p')])), [[62.4, '100%'], [81.2, '25%'], [100, '0%']], 'hauteur = prix, rempli = vendu');
  assert.match(await p.textContent('[data-bp-carte="pt27_boat_party"]'), /Sans limite|No limit/);
  assert.equal(await p.getAttribute('[data-bi-reste]', 'data-bi-reste'), '110', '30 + 80 places connues');
  await p.click('[data-bp-onglet="archives"]');
  assert.deepEqual(await visibles(), ['welcome_party']);
  await p.click('[data-bp-onglet="portimao"]');

  await ouvrirSoiree(p, 'pt27_welcome_party');
  const phases = [];
  for (const id of ['tier_1', 'tier_2', 'tier_3']) { await p.click(`[data-bi-marche="${id}"]`); phases.push(await p.textContent('[data-palier]')); }
  assert.match(phases[0], /(Épuisée|Sold out).*20/);
  assert.match(phases[1], /(En cours|On sale now).*10/);
  assert.match(phases[2], /(À venir|Upcoming).*0/);
  assert.match(await p.getAttribute('[data-bp-renommer]', 'href'), /#\/page\/portimao$/, 'nom changé dans la page de la destination');
  assert.ok((await p.$eval('[data-bp-renommer]', a => a.getBoundingClientRect().height)) >= 44);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'pas de débordement');
  await p.click('[data-vz-fermer]');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.bpModifier), 'pt27_welcome_party', 'retour sur la ligne quittée');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
