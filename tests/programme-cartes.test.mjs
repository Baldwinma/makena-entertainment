// Cartes d'events de la page destination (The Programme, et l'an dernier sur les pages « Plan your week ») : jamais de « Venue TBA » ni « Line-up TBA »,
// lieu juste après l'horaire (sans libellé), description sur 2 lignes au plus, bouton pour commander directement.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const page = async (w = 375, chemin = '/afronation') => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' });
  return { p, ctx };
};

test('aucune mention TBA ni libellé « Venue » sur les cartes', async () => {
  const { p, ctx } = await page();
  const t = await p.evaluate(() => [...document.querySelectorAll('#programme .fs-ev')].map(c => c.textContent).join('\n'));
  assert.ok(t.length > 100);
  assert.doesNotMatch(t, /TBA/);
  assert.doesNotMatch(t, /Venue/);
  await ctx.close();
});

test('le lieu suit directement l\'horaire, sur la même ligne d\'infos', async () => {
  const { p, ctx } = await page(375, '/afronation-after-parties-portimao');
  const r = await p.evaluate(() => [...document.querySelectorAll('.fs-ev .fs-lieu')].map(l => !!l.closest('.fs-m')));
  assert.ok(r.length > 0, 'des lieux affichés (l’an dernier)');
  assert.ok(r.every(Boolean), 'lieu dans la ligne horaire');
  await ctx.close();
});

for (const w of [375, 1280]) test(`description sur 2 lignes au plus (${w})`, async () => {
  const { p, ctx } = await page(w);
  const trop = await p.evaluate(() => [...document.querySelectorAll('#programme .fs-ds')].filter(d => d.offsetParent)
    .filter(d => { const lh = parseFloat(getComputedStyle(d).lineHeight); return d.getBoundingClientRect().height > lh * 2 + 1; }).map(d => d.textContent.slice(0, 30)));
  assert.deepEqual(trop, []);
  await ctx.close();
});

test('programme : Add to cart dans chaque soirée en vente, 44px, sans lien vers les pages archivées', async () => {
  const { p, ctx } = await page();
  const n = await p.evaluate(() => ({ prog: document.querySelectorAll('#programme .fs-ev .fs-dr .fs-add').length,
    cartes: [...document.querySelectorAll('#programme .fs-ev')].filter(c => !c.querySelector('.fs-bientot')).length,
    liens: document.querySelectorAll('#programme a[href^="/events/"]').length }));
  assert.ok(n.prog > 0, 'boutons présents');
  assert.equal(n.prog, n.cartes, 'un bouton par soirée en vente');
  assert.equal(n.liens, 0);
  const h = await p.locator('#programme .fs-add').first().evaluate(x => x.getBoundingClientRect().height);
  assert.ok(Math.round(h * 10) / 10 >= 44, `cible ${h}`);
  assert.deepEqual(p.errs, []);
  await ctx.close();
});
