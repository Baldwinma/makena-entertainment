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
  await p.goto(srv.url + '/portimao', { waitUntil: 'load' }); await toutVoir(p);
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

test('la proposition arrive préparée : la place s’ouvre puis elle monte en fondu (immédiate en mouvement réduit)', async () => {
  for (const reduit of [false, true]) {
    const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: reduit ? 'reduce' : 'no-preference' }); await horsLigne(ctx);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(srv.url + '/portimao', { waitUntil: 'load' }); await toutVoir(p);
    const drs = await p.$$('#programme .fs-dr');
    await (await drs[0].$('.fs-add')).click();
    await p.waitForFunction(() => document.querySelectorAll('.fs-cb-ls li').length >= 1);
    await (await drs[1].$('.fs-add')).click();
    await p.waitForFunction(() => document.querySelectorAll('.fs-cb-ls li').length >= 2);
    await p.waitForFunction(() => { const o = document.querySelector('.fs-cb-of'); return o && !o.hidden; }, null, { timeout: 5000, polling: 16 });
    const debut = await p.evaluate(() => { const o = document.querySelector('.fs-cb-of'); return { h: o.getBoundingClientRect().height, op: +getComputedStyle(o).opacity, anim: o.getAnimations().length }; });
    if (reduit) assert.equal(debut.anim, 0, 'aucune animation en mouvement réduit');
    else { assert.ok(debut.anim > 0, 'animation en cours'); assert.ok(debut.op < 1, `opacité ${debut.op}`); }
    await p.waitForTimeout(700);
    const fin = await p.evaluate(() => { const o = document.querySelector('.fs-cb-of'), b = document.querySelector('.fs-cb');
      return { h: o.getBoundingClientRect().height, op: +getComputedStyle(o).opacity, cb: parseFloat(getComputedStyle(document.body).getPropertyValue('--fs-cb-h')), barre: b.offsetHeight }; });
    assert.ok(fin.h > 30 && fin.op === 1, 'ouverte en entier');
    assert.ok(Math.abs(fin.cb - fin.barre) <= 1, 'la page suit la hauteur de la barre');
    assert.deepEqual(errs, []);
    await ctx.close();
  }
});
