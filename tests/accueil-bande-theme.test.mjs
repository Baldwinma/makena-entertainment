// Accueil : le bandeau défilant se détache du fond sur chaque thème, change de couleur en douceur, et reste lisible à chaque couleur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne } from './aide.mjs';

const lum = c => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('bandeau : se détache du fond, couleurs qui tournent lisibles et fluides, sur chaque thème', async () => {
  const srv = await serveur(async () => null);
  const b = await chromium.launch();
  try {
    for (const theme of ['light', 'dark']) {
      const ctx = await b.newContext({ viewport: { width: 375, height: 800 }, javaScriptEnabled: false });
      await horsLigne(ctx);
      const p = await ctx.newPage();
      await p.goto(srv.url + '/');
      await p.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
      const fonds = [];
      for (const c of ['0', '1', '2', '3']) {
        const m = await p.evaluate(c => {
          const band = document.querySelector('.ac .band'); band.style.transition = 'none';
          band.querySelectorAll('*').forEach(e => { e.style.transition = 'none'; });
          band.dataset.c = c;
          const mot = band.querySelector('.bw'), page = getComputedStyle(document.querySelector('.ac .bandw').parentElement).backgroundColor;
          return { fond: getComputedStyle(band).backgroundColor, texte: getComputedStyle(mot).color, page: page === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : page };
        }, c);
        fonds.push(m.fond);
        assert.ok(contraste(m.fond, m.texte) >= 4.5, `${theme} couleur ${c} : mots lisibles (${m.texte} sur ${m.fond})`);
        if (c === '0') assert.ok(contraste(m.fond, m.page) >= 3, `${theme} : le bandeau se détache du fond de la page (${m.fond} sur ${m.page})`);
      }
      assert.equal(new Set(fonds).size, 4, `${theme} : le fond du bandeau change à chaque couleur (${fonds.join(' | ')})`);
      const tr = await p.evaluate(() => { const band = document.querySelector('.ac .band'); band.style.transition = ''; return getComputedStyle(band).transitionProperty + ' ' + getComputedStyle(band).transitionDuration; });
      assert.match(tr, /background-color/, `${theme} : le changement de couleur est animé (${tr})`);
      await ctx.close();
    }
  } finally { await b.close(); srv.close(); }
});

test('bandeau : légèrement penché, sans débordement horizontal de la page', async () => {
  const srv = await serveur(async () => null);
  const b = await chromium.launch();
  try {
    for (const w of [375, 1280]) {
      const ctx = await b.newContext({ viewport: { width: w, height: 800 } });
      await horsLigne(ctx);
      const p = await ctx.newPage();
      await p.goto(srv.url + '/');
      const m = await p.evaluate(() => ({ rot: getComputedStyle(document.querySelector('.ac .band')).rotate, deb: document.documentElement.scrollWidth - innerWidth }));
      const deg = parseFloat(m.rot);
      assert.ok(deg <= -1 && deg >= -3, `${w}px : bandeau penché entre 1° et 3° (${m.rot})`);
      assert.ok(m.deb <= 0, `${w}px : pas de défilement horizontal (${m.deb}px)`);
      await ctx.close();
    }
  } finally { await b.close(); srv.close(); }
});
