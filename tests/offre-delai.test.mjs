// Barre check-out : la proposition de pass (« Switch to pass ») n'arrive pas en même temps que la ligne ajoutée,
// mais 3 secondes après ; si le panier change entre-temps, le délai repart.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, toutVoir } from './aide.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const visible = p => p.evaluate(() => { const o = document.querySelector('.fs-cb-of'); return !!o && !o.hidden; });

test('proposition 3 s après l’ajout, pas tout de suite', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' }); await toutVoir(p);
  const drs = await p.$$('#programme .fs-dr');
  await (await drs[0].$('.fs-add')).click();
  await p.waitForFunction(() => document.querySelectorAll('.fs-cb-ls li').length >= 1);
  await (await drs[1].$('.fs-add')).click();
  await p.waitForFunction(() => document.querySelectorAll('.fs-cb-ls li').length >= 2);
  const t0 = Date.now();
  await p.waitForTimeout(1500);
  assert.equal(await visible(p), false, 'pas encore à 1,5 s');
  await p.waitForFunction(() => { const o = document.querySelector('.fs-cb-of'); return o && !o.hidden; }, null, { timeout: 4000 });
  const apres = Date.now() - t0;
  assert.ok(apres >= 2500, `apparue après ${apres} ms`);
  assert.deepEqual(errs, []);
  await ctx.close();
});
