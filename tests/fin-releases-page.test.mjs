// Date limite d'une release sur le site : « Community Release ends January 31 » sous les prix des pass, « Ends Jan 31 » sur
// la release en cours des soirées ; après la date, « Ended » (jamais « Sold out ») et prix de départ suivant dès le serveur.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chromium, serveur, horsLigne } from './aide.mjs';
import page from '../netlify/functions/page.mjs';
const require = createRequire(import.meta.url);
const fins = require('../netlify/functions/lib/fin-releases.js');
const cat = require('../netlify/functions/lib/ticket-catalog.js');

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ids = Object.values(cat.listTicketDefinitions()).map(t => t.id).filter(i => /^pt27_/.test(i));
const dispo = (cours, o = {}) => ({ events: ids.map(id => {
  const tiers = cat.getTicketTiers(cat.getTicketDefinition(id)).map((t, k) => ({ id: t.id, name: t.name, amount: t.amount, currency: 'eur', soldOut: k < cours, active: k === cours, lowInventory: false, ...(k < cours ? { termine: true } : {}), ...(k === cours ? o : {}) }));
  return { ticketId: id, soldOut: false, tiers, activeTier: { ...tiers[cours], reste: 100 } };
}) });
const ouvrir = async (corps, { w = 375, cs = 'light' } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: cs, reducedMotion: 'reduce' }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corps) }));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/portimao', { waitUntil: 'load' }); await p.locator('.pk-ph li.now').first().waitFor(); await p.waitForTimeout(300);
  return p;
};
const deborde = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const w of [375, 1280]) for (const cs of ['light', 'dark']) test(`${w} ${cs} : la date limite se lit sur les pass et les soirées`, async () => {
  const p = await ouvrir(dispo(0, { fin: '2027-01-31', finAuj: false }), { w, cs });
  const rel = await p.$$eval('.pk-c[data-pass] .pk-rel', l => l.map(e => ({ t: e.textContent, tient: e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= e.closest('.pk-c').getBoundingClientRect().right })));
  assert.equal(rel.length, 3);
  for (const r of rel) { assert.equal(r.t, 'Community Release ends January 31'); assert.ok(r.tient, 'une ligne, dans la carte'); }
  const now = await p.$$eval('.fs-rl li.now small', l => l.map(e => e.textContent));
  assert.ok(now.length > 3 && now.every(t => t === 'Ends Jan 31'), now.join('|'));
  assert.equal(await deborde(p), 0); assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('dernier jour : « ends today »', async () => {
  const p = await ouvrir(dispo(0, { fin: '2027-01-31', finAuj: true }));
  assert.equal(await p.textContent('[data-pass="pt27_pass_3"] .pk-rel'), 'Community Release ends today');
  assert.equal(await p.locator('.fs-rl li.now small').first().textContent(), 'Ends today');
  await p.context().close();
});

test('après la date : la suivante est en cours, l’ancienne dit « Ended »', async () => {
  const p = await ouvrir(dispo(1));
  assert.equal(await p.textContent('[data-pass="pt27_pass_3"] .pk-rel'), '');
  assert.equal(await p.getAttribute('[data-pass="pt27_pass_3"] .pk-ph li.done', 'data-so'), 'Ended');
  const v = await p.$$eval('.fs-rl', l => l.map(o => [...o.querySelectorAll('li')].slice(0, 2).map(x => x.querySelector('small').textContent)));
  assert.ok(v.every(x => x[0] !== 'Sold out' && x[1] === 'On sale'), JSON.stringify(v[0]));
  await p.context().close();
});

const hier = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10), bientot = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
const rendre = async (chemin, date) => {
  const v = JSON.stringify({ communs: [{ destination: 'portimao', release: 'Community Release', actif: true, date, billets: ids }], propres: [] });
  const r = await page(new Request('https://makenaevents.com' + chemin), {}, async k => (date && k === fins.CLE ? v : null));
  return { h: await r.text(), cache: r.headers.get('netlify-cdn-cache-control') };
};

test('page rendue par le serveur : le prix de départ saute la release terminée, le cache s’arrête à la prochaine date', async () => {
  const pass = h => /data-pass="pt27_pass_3"[^>]*data-prix="(\d+)"/.exec(h)[1];
  const sans = await rendre('/portimao', null), futur = await rendre('/portimao', bientot), passe = await rendre('/portimao', hier);
  const [c, e] = cat.getTicketTiers(cat.getTicketDefinition('pt27_pass_3'));
  assert.equal(pass(sans.h), String(c.amount)); assert.equal(futur.h, sans.h, 'date à venir : même page');
  assert.equal(pass(passe.h), String(e.amount));
  assert.ok(+/s-maxage=(\d+)/.exec(futur.cache)[1] <= 6.1 * 86400, futur.cache);
  const accueil = await rendre('/', hier), avant = await rendre('/', null);
  assert.match(avant.h, /€15\b/); assert.doesNotMatch(accueil.h, /€15\b/, 'accueil : plus de « From €15 »');
  fins.definir(null);
});
