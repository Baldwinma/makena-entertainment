// Sur PC, chaque section occupe la largeur utile et s'aligne sur la même grille (exigence du propriétaire).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

export const PAGES_PC = ['/', '/afronation', '/afro-plus-dc', '/fete-de-la-musique', '/events/dc-welcome-party', '/jamaica', '/trips', '/afronation-after-parties-portimao', '/privacy', '/sign-up', '/ambassador'];
const LARGEURS = [[1440, 900], [1920, 1080]];

/** Pour chaque section de premier niveau : bords du contenu visible et part de la largeur utile vraiment couverte. */
async function mesurer(p) {
  return p.evaluate(() => {
    const vw = innerWidth;
    const pad = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pad')) || 0;
    const racines = [...document.querySelectorAll('main section, footer.vy')].filter(s => !s.parentElement.closest('main section'));
    return racines.filter(s => s.getBoundingClientRect().height > 120).map(s => {
      const iv = [];
      const prend = r => { if (r.width >= 8 && r.height >= 6 && r.width < vw * 0.97 && r.right > 0 && r.left < vw) iv.push([Math.max(0, r.left), Math.min(vw, r.right)]); };
      for (const el of s.querySelectorAll('*')) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' || cs.visibility === 'hidden' || cs.display === 'none' || el.closest('[hidden]')) continue;
        if (el.matches('img,svg,video,canvas,button,input,picture') || cs.backgroundImage !== 'none' || (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && !el.matches('section,div:has(> section)'))) { prend(el.getBoundingClientRect()); continue; }
        for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) prend(q); }
      }
      iv.sort((x, y) => x[0] - y[0]);
      let couvert = 0, fin = -1, g = Infinity, d = -Infinity;
      for (const [a, b] of iv) { g = Math.min(g, a); d = Math.max(d, b); if (b > fin) { couvert += b - Math.max(a, fin); fin = b; } }
      const utile = Math.min(vw, 1680) - 2 * pad;
      return { id: s.id || s.className.split(' ')[0], g: Math.round(g), d: Math.round(d), part: Math.round(couvert / utile * 100), utile };
    });
  });
}

for (const chemin of PAGES_PC) {
  for (const [w, h] of LARGEURS) {
    test(`PC ${w} px : ${chemin} — sections larges et alignées`, async () => {
      const ctx = await b.newContext({ viewport: { width: w, height: h } }); await horsLigne(ctx);
      const p = await ctx.newPage();
      await p.goto(srv.url + chemin, { waitUntil: 'domcontentloaded' });
      await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } scrollTo(0, 0); });
      await p.waitForTimeout(600);
      const m = await mesurer(p);
      await ctx.close();
      /* Sections : au moins 75 % de la largeur utile couverte par du contenu. Pied de page (listes à colonnes) : il s'étend sur 90 % au moins. */
      /* « ab » : manifeste de deux lignes courtes, volontairement sobre depuis la réduction des titres (demande du 2026-12-11). */
      /* « programme » : premier jour affiché d'office (demande du 2026-12-13), une seule soirée certains jours. */
      /* « about » (page événement) : billet de concert vertical, étroit par choix (maquette 2 validée le 2026-12-12). */
      const etroites = m.filter(s => s.id !== 'ab' && s.id !== 'about' && s.id !== 'programme').filter(s => (s.id === 'vyrc' ? (s.d - s.g) / s.utile < 0.9 : s.part < 75)).map(s => `${s.id}: ${s.part} % couverts, ${s.d - s.g}px de large`);
      assert.deepEqual(etroites, [], `sections qui laissent du vide à ${w}px`);
      const bords = m.filter(s => s.id !== 'about').map(s => s.g);
      const ref = Math.min(...bords.filter(x => x > 0));
      const decalees = m.filter(s => s.id !== 'about' && s.g > 0 && Math.abs(s.g - ref) > 24).map(s => `${s.id}: gauche ${s.g} au lieu de ${ref}`);
      assert.deepEqual(decalees, [], 'sections mal alignées à gauche');
    });
  }
}
