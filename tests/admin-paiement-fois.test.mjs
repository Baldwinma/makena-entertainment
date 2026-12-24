// Billets et prix : bloc « Paiement en plusieurs fois » (maquette validée) : réglage par billet (2 à 5 fois), aperçu
// de l'échéancier, « Appliquer aussi à », enregistrement dans le réglage paiement_fois, pastille dans la liste.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, ouvrirSoiree, baseMemoire } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const json = (s, c) => ({ status: s, contentType: 'application/json', body: JSON.stringify(c) });
const T = (id, name, prix) => ({ id, name, defaultPrice: prix, defaultCapacity: 50, effectivePrice: prix, effectiveCapacity: 50, hasOverride: false, vendues: 4, active: true, epuisee: false });
const TICKETS = [
  { id: 'pt99_vip', name: 'VIP Infinite Pass', date: 'June 5 - June 13, 2099', currency: 'eur', tiers: [T('tier_1', 'Release 2', 19900)], enVente: true },
  { id: 'pt99_elite', name: 'Elite Pass', date: 'June 5 - June 13, 2099', currency: 'eur', tiers: [T('tier_1', 'Release 1', 11900)], enVente: true },
  { id: 'pt99_welcome', name: 'Welcome Party', date: 'June 5, 2099', currency: 'eur', tiers: [T('tier_1', 'Early Bird', 2000)], enVente: true },
];
const routes = {
  '**/.netlify/functions/admin-ticket-config': r => r.fulfill(json(200, { tickets: TICKETS })),
  '**/.netlify/functions/admin-settings': r => r.fulfill(json(200, { settings: [] })),
  '**/.netlify/functions/admin-event-content': r => r.fulfill(json(200, { events: [] })),
};

for (const largeur of [375, 1280]) test(`${largeur} px : activer en 5 fois, aperçu, appliquer aussi à un autre billet, pastille`, async () => {
  const base = baseMemoire();
  const p = await ouvrirAdmin(b, srv, { largeur, routes, base });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'pt99_vip');
  const bloc = '[data-fp-bloc="pt99_vip"]';
  await p.click('[data-bi-aller="fois"]');
  await p.waitForSelector(bloc);
  assert.equal(await p.isVisible(`${bloc} [data-fp-reglages]`), false, 'réglages cachés tant que non proposé');
  await p.check(`${bloc} [data-fp-actif]`);
  assert.equal(await p.isVisible(`${bloc} [data-fp-reglages]`), true);
  await p.click(`${bloc} [data-fp="fois"] input[value="5"] >> xpath=..`);
  const echs = await p.$$eval(`${bloc} .mka-fp-ech`, l => l.length);
  assert.equal(echs, 5, 'acompte + 4 échéances');
  assert.match(await p.textContent(`${bloc} [data-fp-apercu]`), /Pay in 5/);
  await p.fill(`${bloc} [data-fp-champ="acompte"]`, '500');
  await p.click(`${bloc} [data-fp-enregistrer]`);
  assert.match(await p.textContent(`${bloc} #fp-acompte-pt99_vip-err`), /prix|price/, 'acompte au-dessus du prix refusé');
  await p.fill(`${bloc} [data-fp-champ="acompte"]`, '50');
  await p.click(`${bloc} [data-fp-aussi] summary`);
  await p.check(`${bloc} [data-fp-aussi-billet="pt99_elite"]`);
  await p.click(`${bloc} [data-fp-enregistrer]`);
  await p.waitForFunction(() => document.querySelector('[data-bp-carte="pt99_elite"] [data-fp-pastille]'));
  const doc = JSON.parse(base.m.get('site:paiement-plusieurs-fois').value);
  assert.deepEqual(doc.regles.map(r => [r.billet, r.fois, r.acompte, r.actif]).sort(), [['pt99_elite', 5, 50, true], ['pt99_vip', 5, 50, true]]);
  assert.match(await p.textContent('[data-bp-carte="pt99_vip"]'), /5×|in 5/);
  assert.equal(await p.$('[data-bp-carte="pt99_welcome"] [data-fp-pastille]'), null);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, 'pas de débordement');
  const petits = await p.$$eval('[data-fp-bloc] button, [data-fp-bloc] .mka-cp-choix, [data-fp-bloc] .mka-fp-interrupteur, [data-fp-bloc] .mka-case', l => l.filter(x => x.offsetParent && x.getBoundingClientRect().height < 44).map(x => x.textContent));
  assert.deepEqual(petits, [], 'cibles de 44 px');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('rôle éditeur : pas de bloc (réglage du propriétaire)', async () => {
  const p = await ouvrirAdmin(b, srv, { routes, api: q => (q.url().includes('nom=paiement_fois') ? json(403, { erreur: 'droits' }) : null) });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'pt99_vip');
  assert.equal(await p.$('[data-bi-aller="fois"]'), null);
  await p.context().close();
});
