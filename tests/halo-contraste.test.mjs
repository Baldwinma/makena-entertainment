// Thème Halo : chaque carte à halo garde un texte lisible sur son fond (contraste 3:1 au moins), en clair et en sombre.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const CARTES = '.fs-accroche,.fs-jour>.fs-ev,.gd-a,a.fs-gd,.fs-seg,.mk-chat,.vo-carte,.vo-px,.fo-pts>li,.fo-nv>li,.fo-et>li,.mk-sb,.pg-som,.pg-aide';
const PAGES = ['/', '/afronation', '/jamaica', '/ambassador', '/sign-up', '/contact', '/privacy', '/afronation-after-parties-portimao'];

for (const theme of ['light', 'dark']) test(`Halo (${theme}) : texte des cartes lisible sur leur fond`, async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage();
  const faibles = [];
  for (const chemin of PAGES) {
    await p.goto(srv.url + chemin);
    faibles.push(...await p.evaluate(({ sel, chemin }) => {
      /* « rgb(…) », « rgba(…) » ou « color(srgb r g b / a) » (valeurs 0–1) */
      const rgba = s => {
        const m = s.match(/[\d.]+/g); if (!m) return null;
        const n = m.map(Number), k = s.startsWith('color(') ? 255 : 1;
        return [n[0] * k, n[1] * k, n[2] * k, n[3] === undefined ? 1 : n[3]];
      };
      const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      const sur = (haut, bas) => haut.slice(0, 3).map((v, i) => v * haut[3] + bas[i] * (1 - haut[3]));
      /* fond réel sous le centre du texte : les éléments empilés à ce point (bulle d'un sélecteur comprise),
         superposés jusqu'à la carte ; un dégradé ou une image autre que la carte = non mesurable */
      const fondDe = (x, carte) => {
        const r = x.getBoundingClientRect();
        const pile = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!pile.includes(carte)) return null;
        const couches = [];
        for (const e of pile) {
          const cs = getComputedStyle(e);
          if (e !== carte && cs.backgroundImage !== 'none') return null;
          const c = rgba(cs.backgroundColor);
          if (c[3] > 0) couches.push(c);
          if (c[3] === 1 || e === carte) break;
        }
        if (!couches.length || couches.at(-1)[3] < 1) return null;
        return couches.reverse().reduce((bas, haut) => sur(haut, bas), couches[0].slice(0, 3));
      };
      return [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length).flatMap(carte =>
        [...carte.querySelectorAll('*')].filter(x => [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && x.getClientRects().length && !x.closest('img,picture,svg'))
          .map(x => (x.scrollIntoView({ block: 'center' }), x))
          .map(x => ({ x, f: fondDe(x, carte), o: +getComputedStyle(x).opacity }))
          .filter(({ f }) => f)
          .map(o => ({ ...o, r: ratio(rgba(getComputedStyle(o.x).color).slice(0, 3), o.f) }))
          .filter(({ r }) => r < 3)
          .map(({ x, r }) => `${chemin} ${carte.className.split(' ')[0]} « ${x.textContent.trim().slice(0, 30)} » ${r.toFixed(2)}`));
    }, { sel: CARTES, chemin }));
  }
  await ctx.close();
  assert.deepEqual(faibles, []);
});
