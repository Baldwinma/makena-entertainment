// Thème sombre : les dates (comptes à rebours, carte d'embarquement) prennent la couleur principale du thème (cyan),
// comme le thème clair met les siennes en avant. Les deux formes du thème sombre sont vérifiées.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const CYAN = 'rgb(51, 195, 214)';
const couleurs = async (chemin, sel, { force = false } = {}) => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, colorScheme: force ? 'light' : 'dark' }); await horsLigne(ctx);
  if (force) await ctx.addInitScript(() => { try { localStorage.setItem('mk-theme', 'dark'); } catch {} });
  const p = await ctx.newPage();
  await p.goto(srv.url + chemin, { waitUntil: 'load' });
  if (force) await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  const r = await p.$$eval(sel, l => l.map(x => getComputedStyle(x).color));
  await ctx.close();
  return r;
};

for (const force of [false, true]) {
  const nom = force ? 'thème choisi' : 'appareil sombre';
  test(`${nom} : chiffres du compte à rebours de la destination en cyan`, async () => {
    const c = await couleurs('/afronation', '#top .fs-u b', { force });
    assert.ok(c.length >= 4, 'compte à rebours présent');
    assert.deepEqual([...new Set(c)], [CYAN]);
  });
  test(`${nom} : dates de la carte d'embarquement en cyan`, async () => {
    const c = await couleurs('/afronation', '#top .fs-bp-d b', { force });
    assert.ok(c.length >= 1);
    assert.deepEqual([...new Set(c)], [CYAN]);
  });
  test(`${nom} : compte à rebours de l'accueil (carte du haut et bloc communauté) en cyan`, async () => {
    const c = await couleurs('/', '.hero .nx .cd b, .ab-cd b', { force });
    assert.ok(c.length >= 4);
    assert.deepEqual([...new Set(c)], [CYAN]);
  });
}

test('thème clair inchangé : chiffres de l\'accueil pas en cyan', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, colorScheme: 'light' }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/', { waitUntil: 'load' });
  const c = await p.$$eval('.hero .nx .cd b', l => l.map(x => getComputedStyle(x).color));
  await ctx.close();
  assert.ok(!c.includes(CYAN));
});
