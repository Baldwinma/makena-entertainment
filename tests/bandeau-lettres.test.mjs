// Bandeau de l'accueil : un mot change lettre par lettre (les lettres défilent puis se posent), sans changer de largeur ;
// le fond de la bande passe par quatre couleurs (data-c, toutes les 5,5 s) : texte et icônes lisibles sur chacune, dans les deux thèmes.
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
  test(`bandeau (${theme}) : texte et icônes lisibles sur chacune des quatre couleurs de fond`, async () => {
    const p = await page({ colorScheme: theme });
    await p.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
    const fonds = new Set();
    for (const c of ['0', '1', '2', '3']) {
      let s = null;
      /* le minuteur du site peut changer la couleur entre-temps : on la remet, on attend la fin du fondu, puis on lit */
      for (let i = 0; i < 20 && !s; i++) {
        await p.evaluate(v => { const bd = document.querySelector('#band'); if (bd.dataset.c !== v) bd.dataset.c = v; }, c);
        await p.waitForTimeout(400);
        s = await p.evaluate(v => { const bd = document.querySelector('#band'); if (bd.dataset.c !== v || bd.getAnimations({ subtree: true }).some(a => a instanceof CSSTransition)) return null; return { bg: getComputedStyle(bd).backgroundColor, mots: [...bd.querySelectorAll('.bt2 > span:nth-child(-n+6) .bw')].map(e => getComputedStyle(e).color), ico: [...bd.querySelectorAll('.bi svg')].map(e => getComputedStyle(e).color) }; }, c);
      }
      assert.ok(s, `couleur ${c} : jamais posée`);
      assert.ok(s.mots.length);
      fonds.add(s.bg);
      for (const m of s.mots) assert.ok(contraste(m, s.bg) >= 4.5, `texte ${m} sur ${s.bg} : ${contraste(m, s.bg).toFixed(2)}`);
      for (const m of s.ico) assert.ok(contraste(m, s.bg) >= 3, `icône ${m} sur ${s.bg} : ${contraste(m, s.bg).toFixed(2)}`);
    }
    assert.equal(fonds.size, 4, 'quatre couleurs : ' + [...fonds]);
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
