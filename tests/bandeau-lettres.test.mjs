// Bandeau de l'accueil : un mot change lettre par lettre (les lettres défilent puis se posent), sans changer de largeur ;
// le fond de la bande reste fixe sur chaque thème (bandeau rendu lisible à la demande du propriétaire), texte et icônes lisibles.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (o = {}) => { const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + '/', { waitUntil: 'load' }); await p.evaluate(() => document.querySelector('.bandw').scrollIntoView({ block: 'center' })); return p; };

test('bandeau : les lettres défilent une à une avant de se poser, et chaque mot garde sa largeur', async () => {
  const p = await page();
  const r = await p.evaluate(() => new Promise(ok => {
    const t = document.querySelector('#band .bt2'), n = t.children.length / 4, bw = [...t.children].slice(0, n).map(s => s.querySelector('.bw'));
    const larg0 = bw.map(e => e.getBoundingClientRect().width), stables = new Set(bw.map(e => e.textContent));
    const vus = new Set(), largeurs = new Set();
    const t0 = performance.now();
    const f = () => { bw.forEach((e, k) => { if (!stables.has(e.textContent)) vus.add(e.textContent); largeurs.add(k + ':' + Math.round(e.getBoundingClientRect().width)); });
      if (performance.now() - t0 < 6000) requestAnimationFrame(f); else ok({ inter: vus.size, changes: [...largeurs].length - n, larg0 }); };
    requestAnimationFrame(f);
  }));
  assert.ok(r.inter >= 4, 'des états intermédiaires lettre par lettre : ' + r.inter);
  assert.equal(r.changes, 0, 'aucun mot ne change de largeur');
  assert.deepEqual(p.errs, []); await p.context().close();
});

const lum = c => { const f = c.startsWith('color(') ? 1 : 255; /* color(srgb 0-1) ou rgb(0-255) */ const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= f; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contraste = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + .05) / (y + .05); };

for (const theme of ['light', 'dark']) {
  test(`bandeau (${theme}) : le fond reste le même pendant l’animation, le texte et les icônes restent lisibles`, async () => {
    const p = await page({ colorScheme: theme });
    await p.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
    const fonds = new Map();
    for (let i = 0; i < 12; i++) {
      await p.waitForTimeout(500);
      const s = await p.evaluate(() => { const bd = document.querySelector('#band'); if (bd.getAnimations({ subtree: true }).some(a => a instanceof CSSTransition)) return null; const cs = getComputedStyle(bd); return { bg: cs.backgroundColor, mots: [...bd.querySelectorAll('.bt2 > span:nth-child(-n+6) .bw')].map(e => getComputedStyle(e).color), ico: [...bd.querySelectorAll('.bi svg')].map(e => getComputedStyle(e).color) }; });
      if (!s || s.bg.includes('0, 0, 0, 0')) continue;
      fonds.set(s.bg, s);
    }
    assert.equal(fonds.size, 1, 'une seule couleur de fond : ' + [...fonds.keys()]);
    for (const [bg, s] of fonds) {
      for (const c of s.mots) assert.ok(contraste(c, bg) >= 4.5, `texte ${c} sur ${bg} : ${contraste(c, bg).toFixed(2)}`);
      for (const c of s.ico) assert.ok(contraste(c, bg) >= 3, `icône ${c} sur ${bg} : ${contraste(c, bg).toFixed(2)}`);
    }
    await p.context().close();
  });
}

test('bandeau : sans animation (reduced motion), la couleur de fond ne change pas', async () => {
  const p = await page({ reducedMotion: 'reduce' });
  const a = await p.evaluate(() => getComputedStyle(document.querySelector('#band')).backgroundColor);
  await p.waitForTimeout(9000);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#band')).backgroundColor), a);
  await p.context().close();
});
