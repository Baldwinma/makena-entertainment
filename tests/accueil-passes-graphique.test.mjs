// Accueil, Past events (maquette 5) : le défilement reste ; sur PC le texte est à gauche et un graphique à droite
// (le total, puis une colonne par jour dont la hauteur suit le nombre d'events) ; sur mobile le graphique passe dessous.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (w, o = {}) => { const ctx = await b.newContext({ viewport: { width: w, height: 812 }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + '/', { waitUntil: 'load' }); return p; };

const lire = p => p.evaluate(() => [...document.querySelectorAll('#pl .pg2')].map(s => {
  const t = s.querySelector('h3').getBoundingClientRect(), g = s.querySelector('.dt').getBoundingClientRect();
  const cols = [...s.querySelectorAll('.dy')].map(y => ({ n: +y.querySelector('.stk').dataset.n, h: y.querySelector('.stk i').offsetHeight }));
  return { cote: g.left >= t.right - 1, dessous: g.top >= t.bottom - 1, cols, blocs: s.querySelectorAll('.stk i').length };
}));

test('PC : graphique à droite du texte, une colonne par jour, hauteur selon le nombre d\'events', async () => {
  const p = await page(1280, { reducedMotion: 'reduce' });
  const r = await lire(p);
  assert.ok(r.length >= 2);
  for (const s of r) {
    assert.ok(s.cote, 'graphique à droite du nom');
    assert.equal(s.blocs, s.cols.length, 'une seule colonne par jour');
    const max = Math.max(...s.cols.map(c => c.n));
    for (const c of s.cols) assert.ok(Math.abs(c.h / s.cols.find(x => x.n === max).h - c.n / max) < .06, `colonne proportionnelle (${c.n}/${max})`);
  }
  assert.deepEqual(p.errs, []);
});

test('mobile : graphique sous le texte, sans débordement', async () => {
  const p = await page(375, { reducedMotion: 'reduce' });
  const r = await lire(p);
  assert.ok(r.every(s => s.dessous), 'graphique sous le texte');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
});
