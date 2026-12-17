// Pages Ambassador et Sign up : photos du site choisies dans l'admin pour se projeter, avantages lisibles, étapes alignées sur PC.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('schéma formulaire : liste de photos (image + description) modifiable dans l’admin', () => {
  const ph = MODELES.formulaire.schema.find(c => c.cle === 'photos');
  assert.ok(ph && ph.type === 'liste', 'champ photos');
  assert.deepEqual(ph.champs.map(c => c.type), ['image', 'texte', 'video']);
});

for (const chemin of ['/sign-up']) for (const w of [375, 1280]) for (const sombre of [false, true]) test(`${chemin} à ${w} px${sombre ? ' (sombre)' : ''} : mur de photos, avantages à icônes, sans débordement`, async () => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: sombre ? 'dark' : 'light' }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + chemin);
  await p.waitForFunction(() => [...document.querySelectorAll('.fo-mur img')].every(i => i.complete && i.naturalWidth > 0));
  const r = await p.evaluate(() => {
    const imgs = [...document.querySelectorAll('.fo-mur img')];
    const pts = [...document.querySelectorAll('.fo-pts li')];
    const vis = imgs.filter(i => { const c = i.getBoundingClientRect(); return c.width > 40 && c.height > 40; });
    return {
      n: imgs.length, vis: vis.length, alts: imgs.every(i => i.alt.trim().length > 3),
      pts: pts.map(li => ({ svg: !!li.querySelector('svg'), t: parseFloat(getComputedStyle(li).fontSize) })),
      ov: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  assert.ok(r.n >= 3, `photos : ${r.n}`);
  assert.ok(r.vis >= 3, `photos visibles : ${r.vis}`);
  assert.ok(r.alts, 'chaque photo a sa description');
  assert.ok(r.pts.length >= 3 && r.pts.every(x => x.svg && x.t >= 15), `avantages : ${JSON.stringify(r.pts)}`);
  assert.equal(r.ov, 0, 'pas de débordement horizontal');
  await ctx.close();
});

for (const chemin of ['/sign-up', '/contact']) test(`${chemin} : les photos bougent et changent toutes seules (plusieurs photos)`, async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 900 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + chemin);
  const vues = () => p.$$eval('.fo-ph', f => f.map(x => x.querySelector('img.is-on')?.getAttribute('src')));
  const avant = await vues();
  const n = await p.$$eval('.fo-mur img', l => l.length);
  assert.ok(n >= 6, `au moins 6 photos : ${n}`);
  assert.equal(avant.filter(Boolean).length, 3, 'une photo visible par carte');
  const flotte = await p.$eval('.fo-ph', f => getComputedStyle(f).animationName);
  assert.notEqual(flotte, 'none', 'les cartes bougent');
  await p.waitForFunction(a => [...document.querySelectorAll('.fo-ph')].some((f, i) => f.querySelector('img.is-on')?.getAttribute('src') !== a[i]), avant, { timeout: 8000 });
  await ctx.close();
});

test('mouvement réduit : photos fixes, aucune animation', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 900 }, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/sign-up');
  const avant = await p.$$eval('.fo-ph img.is-on', l => l.map(i => i.getAttribute('src')));
  await p.waitForTimeout(5000);
  const apres = await p.$$eval('.fo-ph img.is-on', l => l.map(i => i.getAttribute('src')));
  assert.deepEqual(apres, avant);
  assert.equal(await p.$eval('.fo-ph', f => getComputedStyle(f).animationName), 'none');
  await ctx.close();
});

for (const [nom, o] of [['toucher', { hasTouch: true, viewport: { width: 375, height: 900 } }], ['souris, mouvement réduit', { viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' }]]) test(`mur de photos : un clic ou un toucher montre la photo suivante (${nom})`, async () => {
  const ctx = await b.newContext(o); await horsLigne(ctx);
  /* choix cookies déjà fait : le bandeau du bas ne recouvre pas la photo touchée */
  await ctx.addInitScript(() => localStorage.setItem('mk-cookies', JSON.stringify({ c: 'non', t: Date.now() })));
  const p = await ctx.newPage(); await p.goto(srv.url + '/sign-up');
  const src = () => p.$eval('.fo-ph:nth-child(2) img.is-on', i => i.getAttribute('src'));
  const avant = await src();
  if (o.hasTouch) await p.tap('.fo-ph:nth-child(2)', { force: true }); else await p.click('.fo-ph:nth-child(2)');
  assert.notEqual(await src(), avant);
  await ctx.close();
});
