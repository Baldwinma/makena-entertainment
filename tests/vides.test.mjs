// X8 : plus de grands vides entre les blocs, ni avant le pied de page, sur les pages principales.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const PAGES = ['/', '/afronation', '/jamaica', '/trips', '/events/portimao-2027-all-white-night', '/sign-up', '/contact', '/ambassador', '/afriskii', '/afriskii-snow-escape', '/afronation-portimao-faq', '/boat-parties-portimao'];
const MAX = { 375: 90, 1280: 110 };
for (const w of [375, 1280]) test(`${w} px : aucun vide de plus de ${MAX[w]} px entre deux blocs`, async () => {
  const trop = [];
  for (const ch of PAGES) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' }); await horsLigne(ctx);
    const p = await ctx.newPage(); await p.goto(srv.url + ch, { waitUntil: 'load' }); await p.waitForTimeout(400);
    const gaps = await p.evaluate(() => {
    const vis = el => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && el.getBoundingClientRect().height > 0; };
    /* contenu réel : feuilles visibles (texte, images, boutons) */
    const plein = el => { const s = getComputedStyle(el); return (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') || s.backgroundImage !== 'none' || parseFloat(s.borderTopWidth) > 0 || /^(IMG|SVG|VIDEO|INPUT|CANVAS|IFRAME|svg)$/.test(el.tagName) || [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); };
    const items = [...document.querySelectorAll('main *, footer')].filter(el => !el.closest('svg') || el.tagName === 'svg').filter(el => el.tagName === 'FOOTER' || (vis(el) && plein(el) && el.getBoundingClientRect().height < 2000 && !/^(MAIN|SECTION|ARTICLE)$/.test(el.tagName)))
      .map(el => { const q = el.getBoundingClientRect(); return { t: q.top + scrollY, b: q.bottom + scrollY, n: el.tagName + '.' + String(el.className.baseVal ?? el.className).split(' ')[0] + (el.closest('section') ? ' @' + (el.closest('section').id || el.closest('section').className.split(' ')[0]) : '') }; })
      .sort((a, b) => a.t - b.t);
    const gaps = []; let bas = items.length ? items[0].b : 0, prev = items[0];
    for (const it of items.slice(1)) { if (it.t - bas > 0) gaps.push({ g: Math.round(it.t - bas), de: prev.n, a: it.n }); if (it.b > bas) { bas = it.b; prev = it; } }
    return gaps.sort((a, b) => b.g - a.g).slice(0, 4);
  });
    gaps.filter(g => g.g > MAX[w]).forEach(g => trop.push(`${ch} ${g.g}px [${g.de} → ${g.a}]`));
    await ctx.close();
  }
  assert.deepEqual(trop, []);
});
