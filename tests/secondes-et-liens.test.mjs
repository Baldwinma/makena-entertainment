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

for (const chemin of ['/afronation', '/pool-parties-portimao']) test(`${chemin} : Add to cart reste sur la page et n'ajoute que cette soirée`, async () => {
  const { p, ctx } = await ouvrir(chemin, 1280);
  const dr = p.locator('.fs-ev .fs-dr').first();
  const id = await dr.getAttribute('data-ticket-id');
  assert.ok(id, 'tiroir présent');
  await dr.locator('.fs-add').click();
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('makena_cart') || '[]').length === 1);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart')).map(l => [l.ticketId, l.quantity])), [[id, 1]]);
  assert.equal(new URL(p.url()).pathname, chemin);
  await ctx.close();
});
