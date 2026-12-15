// Accueil : le bandeau reste lisible sur chaque thème, même sans script ; Get on the list suit le thème et ne touche pas le bandeau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne } from './aide.mjs';

const lum = c => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('bandeau lisible et Get on the list au bon thème, détaché du bandeau', async () => {
  const srv = await serveur(async () => null);
  const b = await chromium.launch();
  try {
    for (const theme of ['light', 'dark']) {
      const ctx = await b.newContext({ viewport: { width: 375, height: 800 }, javaScriptEnabled: false });
      await horsLigne(ctx);
      const p = await ctx.newPage();
      await p.goto(srv.url + '/');
      await p.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
      const m = await p.evaluate(() => {
        const band = document.querySelector('.ac .band'), mot = band.querySelector('.bw'), join = document.querySelector('.ac .join');
        const h = join.querySelector('.h2');
        return { fond: getComputedStyle(band).backgroundColor, texte: getComputedStyle(mot).color, joinFond: getComputedStyle(join).backgroundColor, titre: getComputedStyle(h).color,
          ecart: h.getBoundingClientRect().top - band.getBoundingClientRect().bottom };
      });
      assert.ok(contraste(m.fond, m.texte) >= 4.5, `${theme} : mots du bandeau lisibles (${m.texte} sur ${m.fond})`);
      assert.ok(contraste(m.joinFond, m.titre) >= 4.5, `${theme} : titre de Get on the list lisible`);
      assert.equal(lum(m.joinFond) > 0.5, theme === 'light', `${theme} : Get on the list suit le thème (${m.joinFond})`);
      assert.ok(m.ecart >= 24, `${theme} : le titre ne touche pas le bandeau (${m.ecart}px)`);
      await ctx.close();
    }
  } finally { await b.close(); srv.close(); }
});
