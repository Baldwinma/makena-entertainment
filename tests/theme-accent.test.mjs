// Couleur d'accent selon le thème : clair = orange d'abord, sombre = cyan d'abord (boutons hors des pass). Les pass gardent la couleur de leur QR.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const couleurs = async (colorScheme) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/portimao', { waitUntil: 'load' });
  const r = await p.evaluate(() => { const x = [...document.querySelectorAll('main .mk-btn--org')].find(x => !x.closest('#passes, dialog')); return x ? getComputedStyle(x).backgroundColor : ''; });
  await ctx.close(); return r;
};

test('hors des pass, les boutons suivent le thème : orange en clair, cyan en sombre', async () => {
  assert.match(await couleurs('dark'), /51, 195, 214/);
  assert.match(await couleurs('light'), /255, 138, 31/);
});

test('pass : la couleur du QR, la même dans les deux thèmes (3X bleu, Elite orange, VIP or)', async () => {
  for (const colorScheme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme, reducedMotion: 'reduce' }); await horsLigne(ctx);
    const p = await ctx.newPage(); await p.goto(srv.url + '/portimao', { waitUntil: 'load' });
    for (const [id, classe, rgb] of [['pt27_pass_3', 'pk-bleu', /16, 181, 176/], ['pt27_pass_5', 'pk-orange', /255, 138, 31/]]) {
      const c = p.locator(`.pk-c[data-pass="${id}"]`);
      assert.match(await c.getAttribute('class'), new RegExp(classe));
      const r = await c.evaluate(e => [getComputedStyle(e.querySelector('.pk-ch')).backgroundColor, getComputedStyle(e, '::before').boxShadow, getComputedStyle(e.querySelector('.pk-ph li.now')).backgroundColor]);
      for (const v of r) assert.match(v, rgb, `${colorScheme} ${id} : ${v}`);
      await c.locator('.pk-ch').click();
      assert.match(await p.locator('#pk-sheet').getAttribute('class'), new RegExp(classe));
      await p.locator('#pk-sheet .pk-pl').first().click();
      assert.match(await p.locator('#pk-sheet .pk-o.on').first().evaluate(e => getComputedStyle(e).boxShadow), rgb, 'feuille de choix');
      await p.locator('#pk-sheet .pk-x').click(); await p.locator('#pk-sheet').waitFor({ state: 'hidden' });
    }
    assert.match(await p.locator('.pk-c[data-pass="pt27_pass_all"]').getAttribute('class'), /pk-or/);
    await ctx.close();
  }
});
