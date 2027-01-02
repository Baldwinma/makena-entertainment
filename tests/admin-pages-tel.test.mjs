// Pages sur téléphone : le même arbre que sur ordinateur, qui se déplie sur place (soirées passées dans leur branche),
// recherche qui ouvre les branches ; éditeur plein écran (onglets du bas masqués, sections ‹ liste › et fil d'avancement,
// barre d'actions sur une ligne, retour vers la liste) ; onglet « Billets » sur une ligne.
import './horloge.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

let srv, b;
before(async () => { const a = await import('./aide.mjs'); srv = await a.serveur(); b = await a.chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });

const apercu = { '**/*?apercu=1': r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title><h1>Aperçu</h1>' }) };
const sansDebord = p => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('375 : l’arbre se déplie sur place, branche passée, ajout, recherche', async () => {
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: apercu });
  await p.goto(srv.url + '/admin#/');
  await p.click('[data-pg-liste]'); /* téléphone : la loupe ouvre la liste complète */
  await p.waitForSelector('[data-ad-groupe="destinations"]');
  assert.deepEqual(await p.$$eval('[data-ad-groupe]', l => l.map(x => x.dataset.adGroupe)), ['site', 'destinations', 'voyages', 'autres']);
  assert.ok(await p.isVisible('[data-ad-ajout-groupe="festival"]'));
  const bt = '[data-ad-ligne="portimao"] [data-ad-basculer="portimao"]';
  const c = await p.$eval(bt, x => { const r = x.getBoundingClientRect(); return [r.width, r.height]; });
  assert.ok(c.every(v => v >= 44), 'flèche facile à toucher ' + c);
  assert.equal(await p.getAttribute(bt, 'aria-expanded'), 'false');
  await p.click(bt);
  assert.equal(await p.getAttribute(bt, 'aria-expanded'), 'true');
  assert.ok(await p.isVisible('[data-ad-ligne="pool-parties-portimao"]'));
  assert.ok(await p.isVisible('[data-ad-ajout-soiree="portimao"]'));
  assert.ok(await sansDebord(p));
  /* soirées passées : une branche de plus */
  await p.click('[data-ad-basculer="passes-portimao"]');
  assert.ok(await p.isVisible('[data-ad-ligne="portimao-makena-boat-party"]'));
  await p.click(bt);
  assert.equal(await p.isVisible('[data-ad-ligne="pool-parties-portimao"]'), false, 'refermée');

  /* recherche : la branche s'ouvre sur le résultat, effacer rend l'arbre */
  await p.fill('#mka-cherche', 'boat');
  await p.waitForSelector('[data-ad-resultats]:not(:empty)');
  assert.ok(await p.isVisible('[data-ad-ligne="portimao-makena-boat-party"]'));
  assert.equal(await p.locator('#mka-cherche').count(), 1);
  await p.fill('#mka-cherche', '');
  await p.waitForFunction(() => document.querySelector('[data-ad-ligne="privacy"]')?.offsetParent);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('375 : éditeur plein écran, sections ‹ liste › et fil, barre sur une ligne, retour à la liste', async () => {
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: apercu, sections: 'une' });
  await p.goto(srv.url + '/admin#/');
  await p.click('[data-pg-liste]'); /* téléphone : la loupe ouvre la liste complète */
  await p.click('[data-ad-ligne="privacy"] a');
  await p.waitForSelector('[data-pg-fiche="privacy"] [data-pg-editer]');
  await p.click('[data-pg-editer]');
  await p.waitForSelector('[data-som-select]');
  /* onglets du bas masqués, barre d'actions collée en bas, sur une seule ligne */
  assert.equal(await p.isVisible('.mka-tete'), false);
  const barre = await p.$$eval('.mka-barre > button', l => l.map(x => { const r = x.getBoundingClientRect(); return { top: Math.round(r.top), h: r.height, droite: r.right }; }));
  assert.ok(barre.length >= 2);
  assert.equal(new Set(barre.map(x => x.top)).size, 1, JSON.stringify(barre));
  assert.ok(barre.every(x => x.h >= 44 && x.droite <= 375));
  assert.equal(await p.$eval('.mka-barre', x => Math.round(window.innerHeight - x.getBoundingClientRect().bottom)), 0);
  /* sections : une à la fois, ‹ liste › */
  assert.equal(await p.isVisible('[data-som-liste]'), false);
  const n = await p.$$eval('[data-som-select] option', l => l.length);
  assert.ok(n >= 2);
  assert.equal(await p.inputValue('[data-som-select]'), '0');
  assert.equal(await p.locator('[data-som-fil] i').count(), n);
  await p.click('[data-som-tel-suivant]');
  assert.equal(await p.inputValue('[data-som-select]'), '1');
  assert.deepEqual(await p.$$eval('[data-som-fil] i', l => l.slice(0, 2).map(x => x.className)), ['fait', 'ici'], 'le fil avance');
  assert.equal(await p.$$eval('.mka-form > .mka-section', l => l.filter(s => !s.hidden).length), 1);
  await p.selectOption('[data-som-select]', '0');
  assert.equal(await p.isVisible('#sec-1'), true);
  /* lien vers la page en ligne : avec l'adresse, dans la dernière section */
  await p.selectOption('[data-som-select]', String(n - 1));
  assert.equal(await p.getAttribute('[data-ad-live]', 'href'), '/privacy');
  assert.ok(await p.isVisible('[data-ad-live]'));
  assert.ok(await sansDebord(p));
  await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/pgt-editeur-375.png' });
  await p.click('[data-ad-retour]');
  await p.waitForSelector('[data-ad-arbre]');
  assert.ok(await p.isVisible('.mka-tete'));
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('375 : l’onglet Billets tient sur une ligne', async () => {
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const p = await ouvrirAdmin(b, srv, { largeur: 375 });
  await p.goto(srv.url + '/admin#/');
  await p.waitForSelector('[data-ad-ecran="billets"]');
  const t = await p.$eval('[data-ad-ecran="billets"] .mka-nav-t', x => ({ texte: x.innerText.trim(), h: x.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(x).lineHeight) || 16 }));
  assert.equal(t.texte, 'Billets');
  assert.ok(t.h < t.lh * 1.5, JSON.stringify(t));
  await p.context().close();
});
