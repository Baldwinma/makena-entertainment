// Cartes d'events de la page destination (The Programme et Last time) : jamais de « Venue TBA » ni « Line-up TBA »,
// lieu juste après l'horaire (sans libellé), description sur 2 lignes au plus, bouton pour commander directement.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const page = async (w = 375) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  return { p, ctx };
};

test('aucune mention TBA ni libellé « Venue » sur les cartes', async () => {
  const { p, ctx } = await page();
  const t = await p.evaluate(() => [...document.querySelectorAll('#programme .fs-ev, #recap .fs-ev')].map(c => c.textContent).join('\n'));
  assert.ok(t.length > 100);
  assert.doesNotMatch(t, /TBA/);
  assert.doesNotMatch(t, /Venue/);
  await ctx.close();
});

test('le lieu suit directement l\'horaire, sur la même ligne d\'infos', async () => {
  const { p, ctx } = await page();
  const r = await p.evaluate(() => [...document.querySelectorAll('.fs-ev .fs-lieu')].map(l => !!l.closest('.fs-m')));
  assert.ok(r.length > 0, 'des lieux affichés (Last time)');
  assert.ok(r.every(Boolean), 'lieu dans la ligne horaire');
  await ctx.close();
});

for (const w of [375, 1280]) test(`description sur 2 lignes au plus (${w})`, async () => {
  const { p, ctx } = await page(w);
  const trop = await p.evaluate(() => [...document.querySelectorAll('#programme .fs-ds, #recap .fs-ds')].filter(d => d.offsetParent)
    .filter(d => { const lh = parseFloat(getComputedStyle(d).lineHeight); return d.getBoundingClientRect().height > lh * 2 + 1; }).map(d => d.textContent.slice(0, 30)));
  assert.deepEqual(trop, []);
  await ctx.close();
});

test('programme : bouton pour commander, 44px, qui ouvre la page de la soirée', async () => {
  const { p, ctx } = await page();
  const n = await p.evaluate(() => ({ prog: document.querySelectorAll('#programme .fs-ev .fs-cmd').length, recap: document.querySelectorAll('#recap .fs-cmd').length,
    cartes: [...document.querySelectorAll('#programme .fs-ev')].filter(c => !c.querySelector('.fs-bientot')).length }));
  assert.ok(n.prog > 0, 'boutons présents');
  assert.equal(n.prog, n.cartes, 'un bouton par soirée en vente');
  assert.equal(n.recap, 0, 'pas de bouton sur les soirées passées');
  const bt = p.locator('#programme .fs-cmd').first();
  const h = await bt.evaluate(x => x.getBoundingClientRect().height);
  assert.ok(Math.round(h * 10) / 10 >= 44, `cible ${h}`);
  const cible = await bt.getAttribute('href');
  assert.match(cible, /^\/events\//);
  await Promise.all([p.waitForURL(u => new URL(u).pathname === cible), bt.click()]);
  assert.deepEqual(p.errs, []);
  await ctx.close();
});
