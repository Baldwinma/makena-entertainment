// Menu A3 : icônes au lieu des numéros, sans « Write us a message » ni adresse Instagram, thèmes tout en bas,
// en-tête toujours visible à la fermeture du menu (plus de saut quand la page reprend sa place).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (w = 375, chemin = '/afronation') => { const ctx = await b.newContext({ viewport: { width: w, height: 800 } }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + chemin, { waitUntil: 'load' }); return p; };
const ouvrir = async p => { await p.evaluate(() => document.getElementById('mk-mb').click()); await p.waitForTimeout(900); };

test('titres du menu : une icône chacun, plus de numéros', async () => {
  const p = await page(); await ouvrir(p);
  const r = await p.$$eval('#mk-menu nav > a, #mk-menu nav > details > summary', l => l.map(x => ({ t: x.textContent.trim(), svg: !!x.querySelector('svg.mk-menu-ic') })));
  assert.ok(r.length >= 4);
  for (const x of r) { assert.ok(x.svg, `icône pour ${x.t}`); assert.doesNotMatch(x.t, /^0\d/); }
  assert.equal(await p.locator('#mk-menu .mk-menu-n').count(), 0);
});

test('menu : ni « Write us a message » ni adresse Instagram ; thèmes tout en bas du panneau', async () => {
  for (const w of [375, 1280]) {
    const p = await page(w); await ouvrir(p);
    const r = await p.evaluate(() => { const m = document.getElementById('mk-menu'), th = m.querySelector('.mk-theme'), vis = [...m.children].filter(x => x.offsetParent && !x.classList.contains('mk-menu-disc'));
      return { txt: m.textContent, ft: m.querySelectorAll('.mk-menu-ft').length, dernier: vis[vis.length - 1] === th, bas: m.getBoundingClientRect().bottom - th.getBoundingClientRect().bottom }; });
    assert.doesNotMatch(r.txt, /write us|@makena/i); assert.equal(r.ft, 0);
    assert.ok(r.dernier, 'thèmes en dernier'); assert.ok(r.bas <= 48, `${w} : à ${r.bas}px du bas`);
  }
});

for (const [w, y] of [[375, 1200], [1280, 1200], [375, 0]]) test(`${w} px, défilé à ${y} : l'en-tête reste à l'écran pendant et après la fermeture du menu`, async () => {
  const p = await page(w); await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(400); await ouvrir(p);
  const suivi = p.evaluate(() => new Promise(res => { const out = [], t0 = performance.now(); const f = () => { out.push(Math.round(document.getElementById('mk-top').getBoundingClientRect().top)); if (performance.now() - t0 < 1500) requestAnimationFrame(f); else res(out); }; requestAnimationFrame(f); }));
  await p.evaluate(() => document.querySelector('.mk-menu-x').click());
  const tops = await suivi;
  assert.ok(Math.min(...tops) > -80, `en-tête parti à ${Math.min(...tops)} px`);
  assert.ok(Math.abs(tops[tops.length - 1]) <= 1, 'revenu en haut');
  assert.equal(await p.evaluate(() => Math.round(scrollY)), y, 'position de lecture gardée');
});

test('panier du menu : nom entier sur une ligne, quantité × prix unitaire dessous, total de ligne à droite, filets fins, total en vedette', async () => {
  for (const w of [375, 1280]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 812 } }); await horsLigne(ctx);
    await ctx.addInitScript(() => localStorage.setItem('makena_cart', JSON.stringify([{ ticketId: 'pt27_welcome_party', quantity: 2, name: 'Welcome Party', price: 1500, currency: 'eur' }, { ticketId: 'pt27_closing_night', quantity: 1, name: 'Makena Closing Night', price: 1500, currency: 'eur' }])));
    const p = await ctx.newPage(); await p.goto(srv.url + '/afronation', { waitUntil: 'load' }); await ouvrir(p);
    await p.locator('#mk-mcart:not([hidden]) li').first().waitFor();
    const r = await p.evaluate(() => { const s = document.getElementById('mk-mcart'), cs = getComputedStyle(s), ul = s.querySelector('.mk-mcart-l').getBoundingClientRect();
      return { bg: cs.backgroundColor, sh: cs.boxShadow, nb: s.querySelector('.mk-mcart-nb')?.textContent || '', tot: parseFloat(getComputedStyle(s.querySelector('.mk-mcart-tot b')).fontSize),
        l: [...s.querySelectorAll('li')].map(li => { const n = li.querySelector('.mk-mcart-nm'), q = li.querySelector('.mk-mcart-mt small'), b = li.querySelector('.mk-mcart-mt b'), ns = getComputedStyle(n);
          return { g: Math.round(n.getBoundingClientRect().left - ul.left), h: n.getBoundingClientRect().height, lh: parseFloat(ns.lineHeight), fs: parseFloat(ns.fontSize), ws: ns.whiteSpace, q: q.textContent, dessous: q.getBoundingClientRect().top >= n.getBoundingClientRect().bottom - 1, droite: Math.round(ul.right - b.getBoundingClientRect().right), sep: getComputedStyle(li).borderBottomStyle }; }) }; });
    assert.equal(r.bg, 'rgba(0, 0, 0, 0)'); assert.equal(r.sh, 'none');
    assert.match(r.nb, /3 tickets/i, 'nombre de billets à côté du titre');
    assert.ok(r.tot >= 20, `total ${r.tot}`);
    assert.match(r.l[0].q, /^2 × €15\.00$/); assert.match(r.l[1].q, /^1 × €15\.00$/);
    for (const x of r.l) { assert.ok(x.g <= 1, `nom sur toute la largeur (${x.g})`); assert.equal(x.ws, 'nowrap'); assert.ok(x.h <= x.lh + 1, 'une ligne'); assert.ok(x.fs >= 14, `taille ${x.fs}`); assert.ok(x.dessous); assert.ok(x.droite <= 1, `total à droite (${x.droite})`); }
    assert.equal(r.l[0].sep, 'solid');
    await ctx.close();
  }
});

for (const w of [375, 1280]) test(`${w} px : pas de contour sur le menu ouvert au toucher (clavier : lien qui glisse, sans contour)`, async () => {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 }, hasTouch: true }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/sign-up', { waitUntil: 'load' });
  await p.tap('#mk-mb'); await p.waitForTimeout(700);
  const vis = () => p.evaluate(() => [...document.querySelectorAll('#mk-menu nav a, #mk-menu nav summary')].filter(x => x.matches(':focus-visible') || getComputedStyle(x).outlineStyle !== 'none').length);
  assert.equal(await vis(), 0, 'toucher : aucun contour');
  assert.equal(await p.evaluate(() => document.activeElement.matches('#mk-menu nav a, #mk-menu nav summary')), false, 'toucher : aucun lien ne reçoit le focus (Safari y dessine un contour)');
  const g = '#mk-menu details.mk-menu-grp summary';
  await p.tap(g); await p.waitForTimeout(500);
  assert.equal(await vis(), 0, 'après avoir touché Destinations');
  const q = await page(w, '/sign-up');
  await q.focus('#mk-mb'); await q.keyboard.press('Enter'); await q.waitForTimeout(700);
  const k = await q.evaluate(() => { const a = document.activeElement; return { lien: a.matches('#mk-menu nav a, #mk-menu nav summary'), o: getComputedStyle(a).outlineStyle, t: getComputedStyle(a.querySelector('.mk-menu-l')).transform }; });
  assert.equal(k.lien, true, 'clavier : focus sur le premier lien');
  assert.equal(k.o, 'none', 'clavier : pas de contour non plus');
  assert.notEqual(k.t, 'none', 'clavier : le lien actif glisse comme au survol');
});

test('icône Trips : une valise (corps + poignée), plus l’avion en papier', async () => {
  const p = await page(375, '/sign-up');
  const svg = await p.$$eval('#mk-menu nav summary, #mk-menu nav a', l => { const t = l.find(x => /^\s*Trips/.test(x.textContent)); return t && t.querySelector('svg.mk-menu-ic').innerHTML; });
  assert.ok(svg, 'lien Trips avec icône');
  assert.match(svg, /<rect/, 'corps de la valise');
  assert.doesNotMatch(svg, /M10\.5 13\.5/, 'ancien avion');
});
