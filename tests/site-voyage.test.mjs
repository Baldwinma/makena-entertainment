import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveur, chromium, horsLigne, rendu, ancienFormulaire, RACINE } from './aide.mjs';
import page from '../netlify/functions/page.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';

const sans = async () => null;

test('jamaica : formulaire d\'intérêt avec les mêmes champs qu\'avant, voyage repérable', async () => {
  const h = await rendu('/jamaica', ancienFormulaire('jamaica'));
  assert.match(h, /<form[^>]+data-voyage-interet[^>]+data-trip="jamaica-april-2027"/);
  for (const n of ['firstName', 'lastName', 'email', 'phone', 'country', 'guests', 'roomPreference']) assert.match(h, new RegExp(`name="${n}"`), n);
  assert.match(h, /<script src="\/assets\/site\/voyage\.js\?v=\w+" defer>/);
  assert.match(h, /"@type":\s*"Event"/);
  assert.match(h, /April 21|Apr 21/);
});

test('trips : les voyages, et les événements rappelés en premier', async () => {
  const h = await rendu('/trips');
  assert.ok(h.includes('href="/jamaica"') && h.includes('href="/afriskii"'));
  assert.match(h, /href="\/#events"/);
  assert.ok(h.indexOf('href="/#events"') < h.indexOf('href="/jamaica"'), 'les événements avant les voyages');
  assert.doesNotMatch(h, /<span class="fs-chip">[^<]*\d\d\+/, 'âge masqué par défaut');
});

test('punta cana passée : le dire, renvoyer vers Jamaica, les anciennes pages redirigent', async () => {
  const h = await rendu('/punta-cana');
  assert.match(h, /This trip is over|Sold out/);
  assert.match(h, /href="\/jamaica"/);
  for (const a of ['/punta-cana-deck', '/punta-cana-flyer', '/punta-cana-deck.html']) {
    const r = await page(new Request('https://makenaevents.com' + a), {}, sans);
    assert.equal(r.status, 301, a); assert.equal(r.headers.get('location'), '/punta-cana');
  }
  assert.ok(!existsSync(join(RACINE, 'punta-cana-deck.html')) && !existsSync(join(RACINE, 'trips.html')) && !existsSync(join(RACINE, 'jamaica.html')));
});

test('menu : les voyages jamais avant les événements', () => {
  const m = DEFAUTS.commun.menu.map(x => x.href);
  const ev = m.findIndex(h => /events|afronation/.test(h)), tr = m.findIndex(h => /trips/.test(h));
  assert.ok(ev > -1 && (tr === -1 || ev < tr), JSON.stringify(m));
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('jamaica : erreurs au départ du champ, envoi identique à l\'ancien formulaire', async () => {
  const vieux = await serveur(ancienFormulaire('jamaica')), ctx = await b.newContext({ viewport: { width: 375, height: 800 } }); await horsLigne(ctx);
  let corps = null;
  await ctx.route('**/.netlify/functions/trip-interest', r => { corps = JSON.parse(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(vieux.url + '/jamaica', { waitUntil: 'load' });
  await p.fill('[name="email"]', 'pas-un-mail'); await p.locator('[name="email"]').blur();
  assert.match(await p.locator('#vi-email-err').textContent(), /email/i);
  await p.fill('[name="firstName"]', 'Ada'); await p.fill('[name="lastName"]', 'L'); await p.fill('[name="email"]', 'ada@example.com');
  await p.fill('[name="phone"]', '+1 555 0100'); await p.selectOption('[name="country"]', 'Canada'); await p.selectOption('[name="guests"]', '2');
  await p.click('.vo-rm label:has([value="triple"])');
  await p.click('[data-voyage-interet] button[type="submit"]');
  await p.waitForSelector('[data-voyage-ok]:not([hidden])');
  assert.deepEqual(corps, { firstName: 'Ada', lastName: 'L', email: 'ada@example.com', phone: '+1 555 0100', country: 'Canada', guests: '2', trip: 'jamaica-april-2027', roomPreference: 'triple' });
  assert.deepEqual(errs, []);
  await ctx.close(); vieux.close();
});

for (const chemin of ['/jamaica', '/trips', '/punta-cana']) for (const w of [320, 375, 1280]) {
  test(`${chemin} à ${w} px : pas de débordement, aucune erreur`, async () => {
    const ctx = await b.newContext({ viewport: { width: w, height: 800 } }); await horsLigne(ctx);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const r = await p.goto(srv.url + chemin, { waitUntil: 'load' });
    assert.equal(r.status(), 200);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    assert.deepEqual(errs, []);
    await ctx.close();
  });
}
