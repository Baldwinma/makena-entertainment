// Programme en annonce : la date d'ouverture « On sale Dec 18 » est mise en avant (bandeau plein, pas un simple contour).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne } from './aide.mjs';

test('navigateur : « On sale … » en bandeau plein, lisible, large et ≥ 44 px', async () => {
  const srv = await serveur(async () => null); /* contenu du dépôt : Portimão annoncée, billets affichés */
  const b = await chromium.launch();
  try {
    for (const largeur of [375, 1280]) {
      const ctx = await b.newContext({ viewport: { width: largeur, height: 800 } });
      await horsLigne(ctx);
      const p = await ctx.newPage();
      await p.goto(srv.url + '/afronation');
      const m = await p.$eval('.fs-dr--ap .fs-bientot', el => {
        const s = getComputedStyle(el), r = el.getBoundingClientRect(), dr = el.closest('.fs-dr').getBoundingClientRect();
        return { fond: s.backgroundColor, h: r.height, large: r.width / dr.width, taille: parseFloat(s.fontSize), texte: el.textContent };
      });
      assert.match(m.texte, /on sale/i);
      assert.notEqual(m.fond, 'rgba(0, 0, 0, 0)', 'fond plein');
      assert.ok(m.h >= 44, `${largeur} : hauteur ${m.h}`);
      assert.ok(m.large > 0.95, `${largeur} : toute la largeur (${m.large})`);
      assert.ok(m.taille >= 16, `${largeur} : texte ${m.taille}px`);
      await ctx.close();
    }
  } finally { await b.close(); srv.close(); }
});
