// Programme : le premier jour est choisi par défaut (All reste disponible) ; tout bouton s'enfonce un peu quand on appuie.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const page = async (o = {}) => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, ...o }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' }); return p;
};

test('programme : le premier jour est sélectionné par défaut, les autres jours masqués', async () => {
  const p = await page();
  const r = await p.evaluate(() => {
    const z = document.querySelector('#programme'), bs = [...z.querySelectorAll('.fs-seg button')];
    return { presse: bs.filter(x => x.getAttribute('aria-pressed') === 'true').map(x => x.dataset.j), premier: bs[0].dataset.j,
      visibles: [...z.querySelectorAll('.fs-jour')].filter(j => !j.hidden).map(j => j.dataset.j) };
  });
  assert.deepEqual(r.presse, [r.premier]);
  assert.deepEqual(r.visibles, [r.premier]);
  await p.click('#programme .fs-seg button[data-j=""]');
  assert.ok(await p.$$eval('#programme .fs-jour', js => js.every(j => !j.hidden)), 'All montre tout');
  assert.deepEqual(p.errs, []);
});

test('bouton appuyé : léger effet enfoncé (échelle < 1), sauf en mouvement réduit', async () => {
  const mesure = async p => {
    const bt = await p.$('#programme .fs-dr .fs-add'); await bt.scrollIntoViewIfNeeded();
    const q = await bt.boundingBox(); await p.mouse.move(q.x + q.width / 2, q.y + q.height / 2); await p.mouse.down(); await p.waitForTimeout(200);
    const t = await bt.evaluate(x => getComputedStyle(x).transform); await p.mouse.up(); return t;
  };
  const t = await mesure(await page());
  const m = t.match(/matrix\(([\d.]+)/);
  assert.ok(m && +m[1] < 1 && +m[1] >= 0.94, `transform ${t}`);
  const tr = await mesure(await page({ reducedMotion: 'reduce' }));
  assert.ok(tr === 'none' || /matrix\(1,/.test(tr), `mouvement réduit : ${tr}`);
});
