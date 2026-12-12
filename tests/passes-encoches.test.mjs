// Cartes pass : les encoches du talon sont de vrais trous (on voit le fond derrière), plus de ronds peints, en clair comme en sombre.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

/* couleur d'un pixel de capture, lue dans une toile */
const pixel = async (ctx, png, x, y) => {
  const q = await ctx.newPage();
  const c = await q.evaluate(async ([s, x, y]) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode();
    const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const g = k.getContext('2d'); g.drawImage(i, 0, 0);
    return [...g.getImageData(x, y, 1, 1).data].slice(0, 3);
  }, [png.toString('base64'), Math.round(x), Math.round(y)]);
  await q.close(); return c;
};
const ecart = (a, z) => Math.max(...a.map((v, i) => Math.abs(v - z[i])));

for (const colorScheme of ['light', 'dark']) {
  for (const w of [375, 1280]) {
    test(`${colorScheme} ${w} : encoches transparentes, bord qui suit l’encoche`, async () => {
      const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme, reducedMotion: 'reduce' }); await horsLigne(ctx);
      const p = await ctx.newPage(); await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
      await p.evaluate(() => document.querySelectorAll('.fs-rv').forEach(e => e.classList.add('in')));
      const c = p.locator('.pk-top');
      await c.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
      const r = await c.evaluate(e => { const a = e.getBoundingClientRect(), s = e.querySelector('.pk-stub').getBoundingClientRect(); return { l: a.left, r: a.right, y: s.top, peint: getComputedStyle(e.querySelector('.pk-stub'), '::before').content }; });
      assert.ok(r.peint === 'none' || r.peint === 'normal', `plus de rond peint : ${r.peint}`);
      const png = await p.screenshot();
      const dedans = await pixel(ctx, png, r.l + 4, r.y), dehors = await pixel(ctx, png, r.l - 8, r.y), carte = await pixel(ctx, png, r.l + 40, r.y + 30);
      assert.ok(ecart(dedans, dehors) <= 6, `trou : ${dedans} vs fond ${dehors}`);
      assert.ok(ecart(dedans, carte) > 6 || ecart(dehors, carte) <= 6, 'le trou se distingue de la carte');
      const d2 = await pixel(ctx, png, r.r - 4, r.y), h2 = await pixel(ctx, png, r.r + 8, r.y);
      assert.ok(ecart(d2, h2) <= 6, `trou droit : ${d2} vs ${h2}`);
      await ctx.close();
    });
  }
}
