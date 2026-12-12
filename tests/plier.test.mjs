// Tous les blocs dépliables du site (Quick answers, FAQ, programme passé…) se plient et se déplient en douceur.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (chemin, o = {}) => { const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + chemin, { waitUntil: 'load' }); return p; };

for (const [chemin, sel] of [['/afronation-portimao-faq', '#faq details']]) {
  test(`${chemin} ${sel} : ouverture et fermeture animées`, async () => {
    const p = await page(chemin);
    const g = p.locator(sel).first();
    await g.scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelectorAll('.fs-rv,.rv').forEach(e => e.classList.add('in')));
    const h = () => g.evaluate(x => x.getBoundingClientRect().height);
    const ferme = await g.evaluate(x => x.open) ? null : await h();
    await g.locator('summary').first().click();
    const anim1 = await g.evaluate(x => x.getAnimations().length);
    await p.waitForTimeout(70); const mi = await h();
    await p.waitForTimeout(650);
    const ouvert = await h();
    assert.equal(await g.evaluate(x => x.open), true);
    assert.equal(await g.locator('summary').first().getAttribute('aria-expanded'), 'true');
    assert.ok(anim1 >= 1 && mi > ferme && mi <= ouvert, `ouverture animée : ${ferme} ≤ ${mi} ≤ ${ouvert}`);
    await g.locator('summary').first().click();
    assert.ok(await g.evaluate(x => x.getAnimations().length) >= 1, 'fermeture animée');
    await p.waitForTimeout(650);
    assert.equal(await g.evaluate(x => x.open), false);
    assert.equal(await g.locator('summary').first().getAttribute('aria-expanded'), 'false');
    assert.ok(Math.abs(await h() - ferme) < 1);
    assert.deepEqual(p.errs, []);
  });
}

test('mouvement réduit : les blocs s’ouvrent sans animation', async () => {
  const p = await page('/afronation-portimao-faq', { reducedMotion: 'reduce' });
  const g = p.locator('#faq details').first();
  await g.locator('summary').click(); await p.waitForTimeout(30);
  assert.equal(await g.evaluate(x => x.open && !x.getAnimations().length), true);
});
