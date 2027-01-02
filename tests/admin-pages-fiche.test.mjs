// Écran Pages, maquette 8 : arbre à gauche, fiche de la page choisie au centre (sections, chaque « Modifier »
// ouvre l'éditeur sur la bonne section), aperçu téléphone à droite. Mobile : arbre puis fiche, aperçu sur bouton.
import './horloge.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

let srv, b;
before(async () => { const a = await import('./aide.mjs'); srv = await a.serveur(); b = await a.chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });

const apercu = { '**/*?apercu=1': r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title><h1>Aperçu</h1>' }) };
const sansDebord = p => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

test('PC : arbre, fiche avec sections, téléphone ; Modifier ouvre la bonne section', async () => {
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const p = await ouvrirAdmin(b, srv, { largeur: 1280, routes: apercu, sections: 'une' });
  await p.goto(srv.url + '/admin#/');
  await p.waitForSelector('[data-pg-fiche] [data-pg-section]');
  /* l'accueil est choisi d'office, le téléphone le montre */
  assert.equal(await p.getAttribute('[data-ad-ligne="accueil"] a', 'aria-current'), 'page');
  assert.ok(await p.isVisible('[data-pg-tel] iframe'));
  /* choisir une autre page : la fiche change, on reste sur la liste */
  await p.click('[data-ad-ligne="privacy"] a');
  await p.waitForFunction(() => document.querySelector('[data-pg-fiche]')?.dataset.pgFiche === 'privacy');
  assert.equal(new URL(p.url()).hash, '#/');
  assert.equal(await p.getAttribute('[data-ad-ligne="privacy"] a', 'aria-current'), 'page');
  assert.match(await p.textContent('[data-pg-fiche] h2'), /\S/);
  assert.equal(await p.getAttribute('[data-pg-editer]', 'href'), '#/page/privacy');
  assert.equal(await p.getAttribute('[data-pg-voir]', 'href'), '/privacy');
  const n = await p.locator('[data-pg-section]').count();
  assert.ok(n >= 2, String(n));
  /* cibles de 44 px, rien ne déborde */
  const h = await p.$eval('[data-pg-section]', a => a.getBoundingClientRect().height);
  assert.ok(h >= 44, String(h));
  assert.ok(await sansDebord(p));
  await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/pg8-1280.png' });
  /* Modifier sur la 2e section : l'éditeur s'ouvre sur ce bloc */
  const titre2 = (await p.textContent('[data-pg-section="2"] [data-pg-section-nom]')).trim();
  await p.click('[data-pg-section="2"]');
  await p.waitForSelector('[data-som][aria-current="true"]');
  assert.match(new URL(p.url()).hash, /^#\/page\/privacy\/2$/);
  assert.equal((await p.textContent('[data-som][aria-current="true"]')).trim(), titre2);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('mobile : la fiche monte en panneau par-dessus l’arbre, avec l’aperçu ; fermer rend l’arbre', async () => {
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: apercu });
  await p.goto(srv.url + '/admin#/');
  await p.click('[data-pg-liste]'); /* téléphone : la loupe ouvre la liste complète */
  await p.waitForSelector('[data-ad-ligne="privacy"]');
  assert.equal(await p.isVisible('[data-pg-fiche]'), false);
  await p.click('[data-ad-ligne="privacy"] a');
  await p.waitForSelector('[data-pg-fiche="privacy"] [data-pg-section]');
  assert.equal(await p.locator('.vz-pan [data-pg-fiche="privacy"]').count(), 1, 'fiche dans un panneau');
  assert.ok(await p.isVisible('[data-pg-tel] iframe'));
  assert.ok(await sansDebord(p));
  await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/pg8-375.png', fullPage: true });
  await p.click('[data-vz-fermer]');
  await p.waitForSelector('.vz-pan[open]', { state: 'detached' });
  assert.ok(await p.isVisible('[data-ad-ligne="privacy"]'), 'l’arbre est resté en place');
  assert.equal(await p.isVisible('[data-pg-fiche]'), false);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
