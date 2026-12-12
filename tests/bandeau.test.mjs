// Bandeau défilant de l'accueil : les genres deviennent des villes, les points deviennent des icônes, au hasard, pendant le défilement.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (o = {}) => { const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + '/', { waitUntil: 'load' }); return p; };
const etat = p => p.evaluate(() => { const t = document.querySelector('#band .bt2'), n = t.children.length / 4;
  const lire = e => ({ mot: e.querySelector('.bw').dataset.m || e.querySelector('.bw').textContent, /* pendant que les lettres défilent : le mot visé */ ico: !!e.querySelector('.bi svg') });
  return { n, tours: [0, 1, 2, 3].map(k => [...t.children].slice(k * n, k * n + n).map(lire)), villes: (document.querySelector('#band').dataset.villes || '').split('|'), haut: Math.round(document.querySelector('#band').getBoundingClientRect().height) }; });

test('bandeau : le contenu donne les genres et les villes des événements, un point entre chaque mot', async () => {
  const h = await rendu('/');
  const m = h.match(/<div class="band" id="band" aria-hidden="true" data-villes="([^"]+)">/);
  assert.ok(m, 'villes posées sur le bandeau');
  const villes = m[1].split('|');
  assert.ok(villes.includes('Paris') && villes.length >= 3 && new Set(villes).size === villes.length, m[1]);
  assert.match(h, /<span><b class="bw">Afrobeats<\/b><i class="bi"><\/i><\/span>/);
});

test('bandeau : pendant le défilement, des genres deviennent des villes et des points deviennent des icônes, à l’identique dans chaque tour', async () => {
  const p = await page();
  await p.evaluate(() => document.querySelector('.bandw').scrollIntoView({ block: 'center' }));
  const a = await etat(p);
  assert.ok(a.tours[0].every(x => !x.ico), 'des points au départ');
  const genres = a.tours[0].map(x => x.mot);
  let vuVille = false, vuIcone = false, vuRetour = false, hauteurs = new Set([a.haut]);
  for (let i = 0; i < 40 && !(vuVille && vuIcone && vuRetour); i++) {
    await p.waitForTimeout(400);
    const e = await etat(p); hauteurs.add(e.haut);
    for (const t of e.tours) assert.deepEqual(t, e.tours[0], 'les quatre tours restent identiques (boucle sans saut)');
    e.tours[0].forEach((x, k) => { if (a.villes.includes(x.mot)) vuVille = true; else assert.equal(x.mot, genres[k], 'un mot est soit son genre, soit une ville'); if (x.ico) vuIcone = true; });
    if (vuVille && e.tours[0].some((x, k) => x.mot === genres[k])) vuRetour = true;
  }
  assert.ok(vuVille, 'un genre est devenu une ville'); assert.ok(vuIcone, 'un point est devenu une icône'); assert.ok(vuRetour, 'tout ne change pas en même temps');
  assert.equal(hauteurs.size, 1, 'la hauteur du bandeau ne bouge pas : ' + [...hauteurs]);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('bandeau : sans animation (reduced motion), les mots et les points ne changent pas', async () => {
  const p = await page({ reducedMotion: 'reduce' });
  await p.evaluate(() => document.querySelector('.bandw').scrollIntoView({ block: 'center' }));
  const a = await etat(p); await p.waitForTimeout(4000); const z = await etat(p);
  assert.deepEqual(z.tours, a.tours); assert.ok(z.tours[0].every(x => !x.ico));
  await p.context().close();
});
