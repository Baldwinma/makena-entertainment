// Programme du festival : dates compactes. Barre de jours en petites cases (jour de la semaine + numéro), titres de jour discrets.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (w, theme = 'light') => {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 } }); await horsLigne(ctx);
  await ctx.addInitScript(t => localStorage.setItem('makena-theme', t), theme);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await p.waitForFunction(() => { const s = document.querySelector('#programme .fs-seg'); return s && !s.hidden; });
  return p;
};

test('barre de jours : petites cases « jour + numéro », le mois n\'est plus répété, tout tient', async () => {
  for (const w of [375, 1280]) {
    const p = await page(w);
    const r = await p.evaluate(() => {
      const seg = document.querySelector('#programme .fs-seg'), bs = [...seg.querySelectorAll('button')], bx = seg.getBoundingClientRect();
      return { tous: bs.at(-1).textContent.trim(), premier: [...bs[0].children].map(c => c.textContent.trim()),
        tailles: bs.slice(0, -1).map(x => ({ h: x.getBoundingClientRect().height, w: x.getBoundingClientRect().width, n: parseFloat(getComputedStyle(x.querySelector('b')).fontSize), s: parseFloat(getComputedStyle(x.querySelector('small')).fontSize) })),
        visibles: bs.filter(x => { const q = x.getBoundingClientRect(); return q.left >= bx.left - 1 && q.right <= bx.right + 1; }).length,
        deborde: document.documentElement.scrollWidth > innerWidth };
    });
    assert.equal(r.tous, 'All', 'le bouton « tous » ne ressemble plus à une date');
    assert.deepEqual(r.premier, ['Sat', '5']);
    for (const t of r.tailles) { assert.ok(t.h >= 44 && t.h <= 50 && t.w >= 44, `case ${t.w}×${t.h}`); assert.ok(t.n <= 16 && t.n >= 14, `numéro ${t.n}px`); assert.ok(t.s >= 12 && t.s <= 12.5, `jour ${t.s}px`); }
    assert.ok(r.visibles >= (w < 600 ? 6 : 10), `${w} : ${r.visibles} cases visibles d'un coup`);
    assert.equal(r.deborde, false); assert.deepEqual(p.errs, []);
  }
});

test('titre de chaque jour : date en clair, sobre, sur une ligne avec le nombre de soirées', async () => {
  for (const w of [375, 1280]) {
    const p = await page(w);
    const r = await p.evaluate(() => [...document.querySelectorAll('#programme .fs-jour h3')].slice(0, 2).map(h => {
      const d = h.querySelector('.fs-jd'), n = h.querySelector('.fs-jn'), c = getComputedStyle(d);
      return { date: d.textContent.trim(), nb: n.textContent.trim(), px: parseFloat(c.fontSize), casse: c.textTransform, esp: parseFloat(c.letterSpacing) || 0,
        ligne: Math.abs(d.getBoundingClientRect().bottom - n.getBoundingClientRect().bottom) < 8, haut: h.getBoundingClientRect().height };
    }));
    assert.deepEqual(r.map(x => [x.date, x.nb]), [['Saturday, June 5', '1 event'], ['Sunday, June 6', '2 events']]);
    for (const x of r) { assert.ok(x.px >= 14 && x.px <= 16, `${x.px}px`); assert.equal(x.casse, 'none'); assert.ok(x.esp < 0.5, 'pas de lettres espacées'); assert.ok(x.ligne && x.haut <= 32, `une ligne (${x.haut}px)`); }
  }
});

test('barre de jours : choisir un jour filtre toujours, la bulle suit, lisible en sombre', async () => {
  const p = await page(375, 'dark');
  await p.click('#programme .fs-seg [data-j="2027-06-08"]'); await p.waitForTimeout(600);
  const r = await p.evaluate(() => { const seg = document.querySelector('#programme .fs-seg'), b = seg.querySelector('[aria-pressed="true"]'), bb = seg.querySelector('.fs-bb').getBoundingClientRect(), q = b.getBoundingClientRect();
    const lum = c => { const [x, y, z] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
    const a = lum(getComputedStyle(b.querySelector('b')).color), f = lum(getComputedStyle(seg.querySelector('.fs-bb')).backgroundColor);
    return { jours: [...document.querySelectorAll('#programme .fs-jour:not([hidden])')].map(j => j.dataset.j), bulle: Math.abs(bb.left - q.left) < 2 && Math.abs(bb.width - q.width) < 2, contraste: (Math.max(a, f) + 0.05) / (Math.min(a, f) + 0.05) }; });
  assert.deepEqual(r.jours, ['2027-06-08']); assert.equal(r.bulle, true); assert.ok(r.contraste >= 4.5, `contraste ${r.contraste}`);
});
