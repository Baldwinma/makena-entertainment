// Pages au téléphone : les vraies pages (sans leurs scripts) dans des cadres qui glissent, rangées par rayon ;
// actions sous le cadre du milieu, pellicule, soirées en panneau, loupe → liste complète. Ordinateur : arbre et fiche, comme avant.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { baseRemplie, ROUTES } from './donnees-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });

const PAGE = '<!doctype html><html><head><title>x</title><script>try{parent.document.title="pirate"}catch{}</script></head><body><main><img loading="lazy" src="/images/accueil/boat.webp" alt="bas"><h1>Vraie page</h1><p data-cible="2999-01-01T00:00:00Z"><b data-u="d">00</b></p></main></body></html>';
const ouvrir = async (options = {}) => {
  const lues = [];
  const p = await ouvrirAdmin(b, srv, { largeur: 390, base: baseRemplie(), ...options, routes: { ...ROUTES, '**/*?apercu=1': r => { lues.push(new URL(r.request().url()).pathname); r.fulfill({ contentType: 'text/html', body: PAGE }); } } });
  await p.waitForSelector('[data-pg-vitrine],[data-pg-fiche]');
  return Object.assign(p, { lues });
};
const ici = p => p.getAttribute('[data-pg-ici]', 'data-pg-ici');
const attendre = (p, id) => p.waitForFunction(x => document.querySelector('[data-pg-ici]')?.dataset.pgIci === x, id);

test('téléphone : la prochaine destination au milieu, vraie page sans script, trois cadres chargés au plus', async () => {
  const p = await ouvrir();
  await p.waitForSelector('.est-ici iframe.pg-tel-la');
  assert.deepEqual(await p.$$eval('[data-pg-rayon]', l => l.map(x => x.dataset.pgRayon)), ['destinations', 'voyages', 'pages', 'infos']);
  assert.equal(await ici(p), 'portimao');
  await p.waitForFunction(() => document.querySelectorAll('.pg-vi iframe').length === 3);
  assert.equal(p.lues[0], '/portimao', 'le milieu d’abord'); assert.equal(p.lues.length, 3);
  const f = p.frameLocator('.est-ici iframe');
  assert.equal(await f.locator('h1').innerText(), 'Vraie page');
  assert.equal(await p.getAttribute('.est-ici iframe', 'sandbox'), 'allow-same-origin', 'aucun script permis');
  assert.notEqual(await p.title(), 'pirate');
  assert.equal(await f.locator('script').count(), 0);
  assert.match(await f.locator('img').getAttribute('src'), /^data:/, 'image du bas jamais chargée');
  assert.ok(Number(await f.locator('[data-u=d]').innerText()) > 1000, 'compte à rebours rempli');
  /* au milieu de l'écran, et rien ne déborde */
  const m = await p.evaluate(() => { const r = document.querySelector('.est-ici').getBoundingClientRect(); return [Math.round(r.x + r.width / 2), document.documentElement.scrollWidth]; });
  assert.ok(Math.abs(m[0] - 195) <= 2 && m[1] <= 390, String(m));
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('téléphone : glisser, rayon, pellicule ; retour sur la page quittée ; une page lue n’est pas relue', async () => {
  const p = await ouvrir();
  await p.waitForFunction(() => document.querySelectorAll('.pg-vi iframe').length === 3);
  await p.click('[data-pg-carte=paris]'); await attendre(p, 'paris');
  assert.equal(await p.$('[data-pg-enfants]'), null, 'aucune soirée : pas de bouton');
  await p.click('[data-pg-rayon=pages]'); await attendre(p, 'accueil');
  await p.click('[data-pg-film=contact]'); await attendre(p, 'contact');
  await p.click('[data-pg-film=portimao]'); await attendre(p, 'portimao');
  assert.equal(await p.getAttribute('[data-pg-rayon=destinations]', 'aria-selected'), 'true');
  await p.waitForSelector('.est-ici iframe.pg-tel-la');
  assert.equal(p.lues.filter(x => x === '/portimao').length, 1);
  await p.click('[data-pg-carte=dc]'); await attendre(p, 'dc');
  await p.click('.pg-vi [data-pg-editer]'); await p.waitForSelector('.pe, .mka-form');
  assert.match(p.url(), /#\/page\/dc$/);
  await p.goBack(); await attendre(p, 'dc');
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('téléphone : soirées en panneau, fiche complète, loupe vers la liste et retour', async () => {
  const p = await ouvrir();
  await p.click('[data-pg-enfants=portimao]'); await p.waitForSelector('[data-pg-enfant]');
  assert.ok(await p.isVisible('[data-ad-ajout-soiree=portimao]'));
  assert.equal(await p.innerText('[data-pg-enfant] b >> nth=0'), 'Welcome Party');
  await p.click('[data-pg-passes]'); assert.ok(await p.isVisible('[data-pg-enfant="portimao-makena-boat-party"]'));
  await p.click('[data-pg-enfant="portimao-makena-boat-party"]'); await p.waitForSelector('[data-pg-fiche="portimao-makena-boat-party"]');
  await p.click('[data-vz-fermer]');
  await p.click('[data-pg-options]'); await p.waitForSelector('[data-pg-fiche=portimao]'); await p.click('[data-vz-fermer]');
  await p.click('[data-pg-liste]'); await p.fill('#mka-cherche', 'boat');
  assert.ok(await p.isVisible('[data-ad-ligne="portimao-makena-boat-party"]'));
  assert.equal(await p.$('[data-pg-vitrine]'), null);
  await p.click('[data-pg-liste]'); await p.waitForSelector('[data-pg-vitrine]');
  assert.equal(await ici(p), 'portimao');
  assert.deepEqual(p.errs, []); await p.context().close();
});

for (const largeur of [320, 375]) test(`${largeur} px : rien ne déborde, cibles de 44 px, anglais`, async () => {
  const p = await ouvrir({ largeur, langue: 'en' });
  await p.waitForSelector('[data-pg-vitrine]');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  assert.equal(await p.innerText('.pg-vi [data-pg-editer]'), 'Edit page');
  const h = await p.$$eval('.pg-vi :is(.vz-bt,.vz-lien,.vz-onglets button,.pg-vi-f button)', l => l.map(x => x.getBoundingClientRect().height));
  assert.ok(h.every(x => x >= 44), String(h));
  await p.context().close();
});

test('ordinateur : l’arbre et la fiche restent, sans vitrine', async () => {
  const p = await ouvrir({ largeur: 1280 });
  await p.waitForSelector('[data-pg-fiche]');
  assert.equal(await p.$('[data-pg-vitrine]'), null); assert.ok(await p.isVisible('#mka-cherche'));
  await p.context().close();
});
