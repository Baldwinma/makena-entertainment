// Pages sur téléphone, maquette « Dossiers en cascade » : dossiers (Site, Destinations, Voyages, Pages et formulaires),
// fil d'Ariane, sous-dossier par destination, recherche = arbre filtré ; éditeur plein écran (onglets du bas masqués,
// sections ‹ liste ›, barre d'actions sur une ligne, retour vers le dossier) ; onglet « Billets » sur une ligne.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

let srv, b;
before(async () => { const a = await import('./aide.mjs'); srv = await a.serveur(); b = await a.chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });

const apercu = { '**/*?apercu=1': r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title><h1>Aperçu</h1>' }) };
const sansDebord = p => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('375 : dossiers, sous-dossier d’une destination, fil d’Ariane, retour, recherche', async () => {
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: apercu });
  await p.goto(srv.url + '/admin#/');
  await p.waitForSelector('[data-ad-dossier="destinations"]');
  assert.deepEqual(await p.$$eval('[data-ad-dossiers] > .ad-dos-liste [data-ad-dossier]', l => l.map(x => x.dataset.adDossier)).then(l => l.slice(0, 4)), ['site', 'destinations', 'voyages', 'autres']);
  assert.ok(await sansDebord(p));
  /* dossiers : cibles ≥ 44 px, titre et compte sur une ligne */
  const h = await p.$eval('[data-ad-dossier="destinations"]', x => x.getBoundingClientRect().height);
  assert.ok(h >= 44, String(h));
  await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/pgt-accueil-375.png' });

  await p.click('[data-ad-dossier="destinations"]');
  await p.waitForSelector('[data-ad-dos-fil]');
  assert.match(await p.textContent('[data-ad-dos-fil]'), /Pages/);
  assert.equal((await p.textContent('[data-ad-dos-titre]')).trim(), 'Destinations');
  assert.ok(await p.isVisible('[data-ad-ajout-groupe="festival"]'));
  await p.click('[data-ad-dossier="portimao"]');
  await p.waitForSelector('[data-ad-ligne="pool-parties-portimao"]');
  assert.match(await p.textContent('[data-ad-dos-fil]'), /Destinations/);
  assert.ok(await p.isVisible('[data-ad-ligne="portimao"]'), 'la page de la destination elle-même');
  assert.ok(await p.isVisible('[data-ad-ajout-soiree="portimao"]'));
  assert.ok(await sansDebord(p));
  await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/pgt-dossier-375.png' });
  /* soirées passées : un sous-dossier de plus */
  await p.click('[data-ad-dossier="passes-portimao"]');
  await p.waitForSelector('[data-ad-ligne="portimao-makena-boat-party"]');
  assert.match(await p.textContent('[data-ad-dos-fil]'), /Destinations.*Portim/);
  await p.click('[data-ad-dos-retour]');
  await p.waitForSelector('[data-ad-dossier="passes-portimao"]');
  await p.click('[data-ad-dos-retour]');
  await p.waitForSelector('[data-ad-dossier="portimao"]');
  await p.click('[data-ad-dos-retour]');
  await p.waitForSelector('[data-ad-dossier="voyages"]');

  /* recherche : l'arbre filtré remplace les dossiers */
  await p.fill('#ad-cherche', 'boat');
  await p.waitForSelector('[data-ad-resultats]');
  assert.ok(await p.isVisible('[data-ad-ligne="portimao-makena-boat-party"]'));
  assert.equal(await p.inputValue('#ad-cherche'), 'boat');
  assert.equal(await p.locator('#ad-cherche').count(), 1);
  await p.click('[data-ad-dos-quitter-recherche]');
  await p.waitForSelector('[data-ad-dossier="destinations"]');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('375 : dossier retenu, éditeur plein écran, sections ‹ liste ›, barre sur une ligne, retour au dossier', async () => {
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: apercu, sections: 'une' });
  await p.goto(srv.url + '/admin#/');
  await p.click('[data-ad-dossier="autres"]');
  await p.click('[data-ad-ligne="privacy"] a');
  await p.waitForSelector('[data-pg-fiche="privacy"] [data-pg-editer]');
  await p.click('[data-pg-editer]');
  await p.waitForSelector('[data-som-select]');
  /* onglets du bas masqués, barre d'actions collée en bas, sur une seule ligne */
  assert.equal(await p.isVisible('.ad-tete'), false);
  const barre = await p.$$eval('.ad-barre > button', l => l.map(x => { const r = x.getBoundingClientRect(); return { top: Math.round(r.top), h: r.height, droite: r.right }; }));
  assert.ok(barre.length >= 2);
  assert.equal(new Set(barre.map(x => x.top)).size, 1, JSON.stringify(barre));
  assert.ok(barre.every(x => x.h >= 44 && x.droite <= 375));
  assert.equal(await p.$eval('.ad-barre', x => Math.round(window.innerHeight - x.getBoundingClientRect().bottom)), 0);
  /* sections : une à la fois, ‹ liste › */
  assert.equal(await p.isVisible('.ad-som-liste'), false);
  const n = await p.$$eval('[data-som-select] option', l => l.length);
  assert.ok(n >= 2);
  assert.equal(await p.inputValue('[data-som-select]'), '0');
  await p.click('[data-som-tel-suivant]');
  assert.equal(await p.inputValue('[data-som-select]'), '1');
  assert.equal(await p.$$eval('.ad-form > .ad-section', l => l.filter(s => !s.hidden).length), 1);
  await p.selectOption('[data-som-select]', '0');
  assert.equal(await p.isVisible('#sec-1'), true);
  /* lien vers la page en ligne compact (sans le chemin) */
  assert.equal(await p.isVisible('.ad-live-c'), false);
  assert.ok(await sansDebord(p));
  await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/pgt-editeur-375.png' });
  /* retour : le dossier où l'on était */
  await p.click('[data-ad-retour]');
  await p.waitForSelector('[data-ad-dos-titre]');
  assert.equal((await p.textContent('[data-ad-dos-titre]')).trim(), 'Pages et formulaires');
  assert.ok(await p.isVisible('.ad-tete'));
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('375 : l’onglet Billets tient sur une ligne', async () => {
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const p = await ouvrirAdmin(b, srv, { largeur: 375 });
  await p.goto(srv.url + '/admin#/');
  await p.waitForSelector('[data-ad-ecran="billets"]');
  const t = await p.$eval('[data-ad-ecran="billets"] .ad-nav-t', x => ({ texte: x.innerText.trim(), h: x.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(x).lineHeight) || 16 }));
  assert.equal(t.texte, 'Billets');
  assert.ok(t.h < t.lh * 1.5, JSON.stringify(t));
  await p.context().close();
});
