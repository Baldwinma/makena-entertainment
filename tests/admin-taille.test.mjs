// Réglages › Taille du texte : trois tailles, tout l'admin suit la même échelle, rien ne se décale ; titres comme sur le site.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { ROUTES, baseRemplie } from './donnees-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const ouvrir = largeur => ouvrirAdmin(b, srv, { largeur, base: baseRemplie(), routes: ROUTES });
const mesurer = (p, sel) => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });

test('trois tailles : le texte et les boutons rétrécissent ensemble, le choix reste après un rechargement', async () => {
  const p = await ouvrir(390);
  await p.goto(srv.url + '/admin#/reglages/outils'); await p.waitForSelector('.ta button');
  assert.deepEqual(await p.$$eval('.ta button', x => x.map(e => [e.dataset.taille, e.getAttribute('aria-pressed')])), [['petite', 'false'], ['moyenne', 'false'], ['grande', 'true']]);
  const barre = 'nav a[data-ad-ecran="ventes"]', grande = await mesurer(p, '.vz-tete h1'), boutonG = (await mesurer(p, '.vz-onglets [role=tab]'))[1], navG = (await mesurer(p, barre))[1];
  for (const [nom, k] of [['moyenne', .93], ['petite', .86]]) {
    await p.click(`[data-taille=${nom}]`);
    assert.equal(await p.getAttribute(`[data-taille=${nom}]`, 'aria-pressed'), 'true');
    for (const [sel, avant] of [['.vz-tete h1', grande[1]], ['.vz-onglets [role=tab]', boutonG], [barre, navG]]) assert.ok(Math.abs((await mesurer(p, sel))[1] / avant - k) < .03, `${nom} ${sel} suit l’échelle`);
  }
  await p.reload(); await p.waitForSelector('.ta button');
  assert.equal(await p.getAttribute('[data-taille=petite]', 'aria-pressed'), 'true');
  await p.click('[data-taille=grande]');
  assert.deepEqual(await mesurer(p, '.vz-tete h1'), grande, 'la grande est la taille d’origine');
  assert.deepEqual(p.errs, []); await p.context().close();
});

for (const largeur of [375, 1280]) test(`petite taille à ${largeur} px : aucun écran ne déborde, les feuilles gardent la vraie hauteur`, async () => {
  const p = await ouvrir(largeur);
  await p.addInitScript(() => { if (window === top) localStorage.setItem('mk-admin-taille', 'petite'); });
  for (const e of ['ventes', 'billets', '', 'images', 'codes', 'reglages', 'comptes', 'scan']) {
    await p.goto(srv.url + '/admin#/' + e); await p.waitForSelector('#mka-main :is(h1,h2)'); await p.waitForTimeout(400);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${e || 'pages'} : rien ne déborde`);
  }
  const plein = await p.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:calc(100vw*var(--ech));height:calc(100dvh*var(--ech))'; document.body.append(d); const r = d.getBoundingClientRect(); d.remove(); return [Math.round(r.width) - innerWidth, Math.round(r.height) - innerHeight]; });
  assert.ok(plein.every(x => Math.abs(x) <= 1), String(plein));
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('titres comme sur le site : majuscules, dernier mot en couleur, sur une ligne', async () => {
  const p = await ouvrir(375);
  await p.goto(srv.url + '/admin#/ventes'); await p.waitForSelector('.vz-sec-t h2 .tt');
  const l = await p.$$eval('.vz-sec-t h2 .tt', x => x.map(e => { const s = getComputedStyle(e), f = e.querySelector('em'); return { t: e.textContent, maj: s.textTransform, police: s.fontFamily, lignes: Math.round(e.offsetHeight / (parseFloat(s.fontSize) * 1.12)), couleur: !f || getComputedStyle(f).color !== s.color, deborde: e.scrollWidth > e.clientWidth + 1, px: parseFloat(s.fontSize) }; }));
  assert.ok(l.length > 3);
  for (const x of l) assert.ok(x.maj === 'uppercase' && /^"?Unbounded/.test(x.police) && x.lignes === 1 && x.couleur && !x.deborde && x.px >= 12, JSON.stringify(x));
  await p.context().close();
});
