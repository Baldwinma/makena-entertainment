// Accueil · hero « titre en bas » : objets tout en bas de la photo, photo plus claire,
// et sous le bouton la carte « Next » du makena_website à l'identique (vignette, nom, dates, 4 tuiles, néon).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (w = 375, theme) => { const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(() => { window.__acNow = new Date('2026-12-09T23:00:00Z').getTime(); });
  if (theme) await p.addInitScript(t => { try { localStorage.setItem('makena-theme', t); } catch {} }, theme);
  await p.goto(srv.url + '/', { waitUntil: 'load' }); await p.waitForTimeout(400); return p; };

test('hero : carte « Next » du makena_website juste sous le bouton, 4 tuiles, un tap mène à l\'event', async () => {
  const p = await page();
  const nx = p.locator('#hero .hm .bt + a.nx');
  assert.equal(await nx.count(), 1, 'carte juste après le bouton');
  assert.equal(await p.locator('#hero > a.nx').count(), 0, 'plus de carte au-dessus du titre');
  assert.equal(await nx.getAttribute('href'), '#ev-portimao');
  assert.equal((await nx.locator('.tag').innerText()).trim().toLowerCase(), 'next');
  assert.equal(await nx.locator('.nth').count(), 1);
  assert.equal(await nx.locator('.bd.neon').count(), 1);
  assert.equal(await nx.locator('#ac-cd.cd > span').count(), 4);
  assert.equal((await p.textContent('#ac-cd [data-u="d"]')).trim(), '177');
  assert.ok((await nx.boundingBox()).height >= 44);
  assert.equal(await nx.getAttribute('aria-label'), null, 'nom lu = texte visible + précisions cachées');
  assert.match(await nx.locator('.mk-vh').textContent(), /Portimão/);
  assert.deepEqual(p.errs, []);
});

test('hero : titre, bouton et carte tout en bas, carte alignée sur le bouton, sans débordement (375 et 1280)', async () => {
  for (const w of [375, 1280]) {
    const p = await page(w);
    const r = await p.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect();
      return { hero: q('#hero'), hm: q('#hero .hm'), btn: q('#hero .hm .bt'), nx: q('#hero .hm .nx'), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
    assert.ok(r.hm.top > r.hero.top + r.hero.height * .35, `${w} : titre dans le bas du hero`);
    assert.ok(r.nx.bottom <= r.hero.bottom && r.hero.bottom - r.nx.bottom <= 90, `${w} : carte collée au bas (${Math.round(r.hero.bottom - r.nx.bottom)}px)`);
    assert.ok(Math.abs(r.nx.left - r.btn.left) <= 1, `${w} : carte alignée sur le bouton`);
    assert.ok(r.sw <= r.cw, `${w} : pas de débordement`);
  }
});

test('hero : photo plus claire (bas moins sombre), tuiles lisibles en clair et en sombre', async () => {
  for (const theme of ['light', 'dark']) {
    const p = await page(375, theme);
    const v = await p.evaluate(() => { const cs = s => getComputedStyle(document.querySelector(s));
      return { f: cs('#hb .l0').filter, g: cs('#hb .l3').backgroundImage, t: parseFloat(cs('#ac-cd [data-u="d"]').fontSize), s: parseFloat(cs('#ac-cd small').fontSize), ln: parseFloat(cs('#hero .ln').fontSize) }; });
    const br = parseFloat((v.f.match(/brightness\(([\d.]+)\)/) || [])[1]);
    assert.ok(br >= .75, `${theme} : photo ${v.f}`);
    const alphas = [...v.g.matchAll(/rgba\([^)]*,\s*([\d.]+)\)/g)].map(m => +m[1]);
    assert.ok(Math.max(...alphas) <= .4, `${theme} : voile ${v.g}`);
    assert.ok(v.ln <= 34, `${theme} : titre ${v.ln}px`);
    assert.ok(v.t <= 20 && v.s >= 12, `${theme} : chiffres ${v.t}px, unités ${v.s}px`);
  }
});
