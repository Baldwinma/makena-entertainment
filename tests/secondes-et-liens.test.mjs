// Comptes à rebours : les secondes partout (page événement, section rose de l'accueil).
// Cartes du programme : « Get tickets » ouvre la page de la soirée, sans rien mettre au panier.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ouvrir = async (chemin, w = 375) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' });
  return { p, ctx };
};

test('page événement : le compte à rebours affiche les secondes, qui défilent', async () => {
  const { p, ctx } = await ouvrir('/events/portimao-2027-welcome-party');
  const s = p.locator('.fs-cd [data-u="s"]');
  assert.equal(await s.count(), 1, 'case des secondes');
  const s0 = await s.textContent();
  await p.waitForFunction(v => document.querySelector('.fs-cd [data-u="s"]').textContent !== v, s0, { timeout: 2500 });
  assert.deepEqual(p.errs, []);
  await ctx.close();
});

test('accueil, section rose : le compte à rebours affiche les secondes, qui défilent', async () => {
  const { p, ctx } = await ouvrir('/');
  const s = p.locator('#ac-cd2 [data-u="s"]');
  assert.equal(await s.count(), 1, 'case des secondes');
  const s0 = await s.textContent();
  await p.waitForFunction(v => document.querySelector('#ac-cd2 [data-u="s"]').textContent !== v, s0, { timeout: 2500 });
  await ctx.close();
});

for (const chemin of ['/afronation', '/pool-parties-portimao']) test(`${chemin} : Get tickets ouvre la page de la soirée, panier intact`, async () => {
  const { p, ctx } = await ouvrir(chemin, 1280);
  const r = await p.evaluate(() => [...document.querySelectorAll('.fs-ev')].filter(c => c.querySelector('.fs-cmd')).map(c => ({
    tag: c.querySelector('.fs-cmd').tagName, href: c.querySelector('.fs-cmd').getAttribute('href'), page: c.querySelector('h4 a')?.getAttribute('href') || null })));
  assert.ok(r.length > 0, 'boutons présents');
  for (const x of r.filter(x => x.page)) { assert.equal(x.tag, 'A'); assert.equal(x.href, x.page); }
  const bt = p.locator('.fs-ev a.fs-cmd').first();
  const cible = await bt.getAttribute('href');
  await Promise.all([p.waitForURL(u => new URL(u).pathname === cible), bt.click()]);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]').length), 0, 'rien au panier');
  await ctx.close();
});
