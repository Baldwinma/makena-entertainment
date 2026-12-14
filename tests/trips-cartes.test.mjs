// Page /trips : cartes « carte d’embarquement » (arrivée → départ, lieu, durée, talon avec prix et vrai bouton),
// fond de carte distinct du fond de la page dans les deux thèmes, cartes empilées verticalement.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (w = 375, theme = 'light') => {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 }, colorScheme: theme }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/trips', { waitUntil: 'domcontentloaded' }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  return p;
};

test('trips : la carte montre arrivée → départ, lieu, durée et prix', async () => {
  const p = await page();
  const c = await p.evaluate(() => { const c = document.querySelector('.vs-top .vs-c'); const t = s => [...c.querySelectorAll(s)].map(e => e.textContent.replace(/\s+/g, ' ').trim()); return { href: c.getAttribute('href'), jours: t('.vs-j b'), noms: t('.vs-j .mk-mono'), lieu: t('.vs-lieu')[0], duree: t('.vs-du')[0], prix: t('.vs-px')[0], titre: t('.vs-n')[0] }; });
  assert.equal(c.href, '/afriskii');
  assert.equal(c.titre, 'Afriskii ski weekend');
  assert.deepEqual(c.jours, ['Thu 4 Feb', 'Mon 8 Feb']);
  assert.deepEqual(c.noms, ['Check-in', 'Check-out']);
  assert.equal(c.lieu, 'Camelback Resort, PA');
  assert.equal(c.duree, '5 days · 4 nights');
  assert.equal(c.prix, 'From $255');
  assert.deepEqual(p.errs, []);
});

test('trips : un vrai bouton plein, d’au moins 44 px, qui suit le statut de la page voyage', async () => {
  for (const w of [375, 1280]) {
    const p = await page(w);
    const r = await p.evaluate(() => [...document.querySelectorAll('.vs-top .vs-bt')].map(e => { const cs = getComputedStyle(e), q = e.getBoundingClientRect(); return { t: e.textContent.trim(), h: q.height, w: q.width, bg: cs.backgroundColor, rond: parseFloat(cs.borderRadius) }; }));
    assert.deepEqual(r.map(x => x.t), ['Join the list', 'Join the list']); /* Afriskii et Jamaica : liste d'intérêt sur leur page */
    for (const x of r) { assert.ok(x.h >= 44, `${w} : bouton de ${x.h}px`); assert.ok(x.w >= 120, `${w} : bouton de ${x.w}px de large`); assert.notEqual(x.bg, 'rgba(0, 0, 0, 0)'); assert.ok(x.rond >= 20); }
  }
});

test('trips : le fond de la carte se distingue du fond de la page, en clair et en sombre', async () => {
  const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  for (const theme of ['light', 'dark']) {
    const p = await page(375, theme);
    const r = await p.evaluate(() => ({ carte: getComputedStyle(document.querySelector('.vs-top .vs-c')).backgroundColor, fond: getComputedStyle(document.querySelector('.vs-top')).backgroundColor }));
    const a = lum(r.carte), f = lum(r.fond), ratio = (Math.max(a, f) + .05) / (Math.min(a, f) + .05);
    assert.ok(ratio >= 1.25, `${theme} : carte ${r.carte} sur fond ${r.fond} (rapport ${ratio.toFixed(2)})`);
  }
});

test('trips : les cartes défilent verticalement, l’une sous l’autre', async () => {
  for (const w of [375, 1280]) {
    const p = await page(w);
    const r = await p.evaluate(() => ({ c: [...document.querySelectorAll('.vs-top .vs-c')].map(e => { const q = e.getBoundingClientRect(); return [Math.round(q.top), Math.round(q.bottom), Math.round(q.left)]; }), ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, g: (() => { const g = document.querySelector('.vs-top .vs-grille'); return g.scrollWidth - g.clientWidth; })() }));
    assert.equal(r.c.length, 2);
    assert.ok(r.c[1][0] >= r.c[0][1], `${w} : la 2e carte est sous la 1re (${r.c})`);
    assert.equal(r.c[1][2], r.c[0][2], `${w} : cartes alignées à gauche`);
    assert.equal(r.ov, 0); assert.equal(r.g, 0);
  }
});
