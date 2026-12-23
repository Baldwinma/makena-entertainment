// Animations de l'accueil : la carte graphique seule (transform, opacité), et en pause hors de l'écran.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const page = async (w = 390) => {
  const c = await b.newContext({ viewport: { width: w, height: 844 } }); await horsLigne(c);
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/');
  return p;
};
const DECOR = ['eq', 'wv', 'pd', 'rp'];
const etats = p => p.evaluate(noms => [...new Set(document.getAnimations().filter(a => noms.includes(a.animationName)).map(a => a.playState))], DECOR);

test('bordure, égaliseur, foule, punaises : seulement transform et opacité (ni mise en page ni redessin)', async () => {
  const p = await page();
  const props = await p.evaluate(noms => {
    const m = {};
    for (const a of document.getAnimations()) {
      if (!noms.includes(a.animationName)) continue;
      m[a.animationName] = [...new Set(a.effect.getKeyframes().flatMap(Object.keys))].filter(c => !['transform', 'opacity', 'offset', 'computedOffset', 'easing', 'composite'].includes(c));
    }
    return m;
  }, [...DECOR, 'bd-tour', 'bd-souffle', 'kick']);
  assert.ok('eq' in props && 'bd-tour' in props);
  for (const [nom, l] of Object.entries(props)) assert.deepEqual(l, [], nom);
});

test('chiffres clés : en pause loin de l’écran, animés quand on y arrive, puis de nouveau en pause', async () => {
  const p = await page();
  const attendre = dort => p.waitForFunction(d => {
    const g = document.querySelector('#rg'), av = g.querySelector('animateMotion');
    return g.classList.contains('dort') === d && av.ownerSVGElement.animationsPaused() === d;
  }, dort);
  await attendre(true);
  assert.deepEqual(await etats(p), ['paused']);
  await p.evaluate(() => document.querySelector('#rg').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await attendre(false);
  assert.deepEqual(await etats(p), ['running']);
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await attendre(true);
  assert.deepEqual(p.errs, []);
});

test('lumière : l’image reste fixe à l’écran pendant que la fenêtre se déplace', async () => {
  for (const w of [390, 1280]) {
    const p = await page(w);
    await p.waitForTimeout(3000); /* fin de l'ouverture */
    const ecarts = await p.evaluate(() => {
      const hb = document.querySelector('#hb'), H = hb.getBoundingClientRect(), l = hb.querySelector('.hs.on .l1'), r = [];
      for (const [x, y] of [[20, 30], [73.31, 61.7]]) {
        hb.style.setProperty('--x', x); hb.style.setProperty('--y', y);
        const f = l.getBoundingClientRect(), g = l.firstElementChild.getBoundingClientRect();
        r.push(f.left + f.width / 2 - H.left - H.width * x / 100, f.top + f.height / 2 - H.top - H.height * y / 100, g.left - H.left, g.top - H.top, g.width - H.width, g.height - H.height);
      }
      return r;
    });
    for (const v of ecarts) assert.ok(Math.abs(v) < .6, `${w} : écart ${v}px`);
  }
});
