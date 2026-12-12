// Couleur d'accent selon le thème : clair = orange d'abord, sombre = cyan d'abord (boutons, sélections, carte vedette, panier).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const couleurs = async (colorScheme) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  const r = await p.evaluate(() => {
    const cs = (s, k, ps) => { const e = document.querySelector(s); return e ? getComputedStyle(e, ps)[k] : ''; };
    return { btn: cs('.pk-c:not(.pk-or) .mk-btn--org', 'backgroundColor'), tag: cs('.pk-top .pk-tag', 'backgroundColor'), top: cs('.pk-top', 'boxShadow', '::before') };
  });
  await ctx.close(); return r;
};

test('thème sombre : boutons, étiquette et cadre de la carte vedette en cyan', async () => {
  const r = await couleurs('dark');
  for (const [k, v] of Object.entries(r)) assert.match(v, /51, 195, 214/, `${k} : ${v}`);
});

test('thème clair : ils restent orange', async () => {
  const r = await couleurs('light');
  for (const [k, v] of Object.entries(r)) assert.match(v, /255, 138, 31/, `${k} : ${v}`);
});
