// Éditeur de page : une section (bloc) à la fois, lien vers la page en ligne bien visible,
// le nom de la page ouvre l'arborescence sur place (page courante et ses dossiers ouverts).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ID = 'portimao-2027-welcome-party';
async function ouvrir(largeur) {
  const p = await ouvrirAdmin(b, srv, { largeur, sections: 'une' });
  await p.goto(srv.url + '/admin#/page/' + ID);
  await p.waitForSelector('[data-pe-champs] .mka-section');
  return p;
}
const visibles = p => p.$$eval('[data-pe-champs] .mka-section', l => l.filter(s => !s.hidden && s.offsetParent).map(s => s.querySelector('h2, legend')?.textContent));

for (const largeur of [1280]) test(`${largeur} px : une section à la fois, navigation par blocs, lien live`, async () => {
  const p = await ouvrir(largeur);
  const onglets = p.locator('[data-som]');
  const n = await onglets.count();
  assert.ok(n >= 5, `au moins 5 blocs (${n})`);
  assert.equal((await visibles(p)).length, 1, 'une seule section affichée');
  /* « Contenu principal » coupé en blocs plus courts */
  const titres = await onglets.allTextContents();
  assert.ok(titres.some(x => /essentiel/i.test(x)) && titres.some(x => /date/i.test(x)), titres.join(' | '));
  assert.equal(await onglets.first().getAttribute('aria-current'), 'true');
  /* clic sur un bloc */
  await onglets.nth(2).click();
  assert.deepEqual(await visibles(p), [(await onglets.nth(2).textContent()).replace(/\s*\d+$/, '').trim()].map(x => x), 'le bloc cliqué');
  assert.equal(await onglets.nth(2).getAttribute('aria-current'), 'true');
  /* suivant / précédent en bas du bloc */
  await p.locator('.mka-section:not([hidden]) [data-som-suivant]').click();
  assert.equal(await onglets.nth(3).getAttribute('aria-current'), 'true');
  await p.locator('.mka-section:not([hidden]) [data-som-precedent]').click();
  assert.equal(await onglets.nth(2).getAttribute('aria-current'), 'true');
  /* lien vers la page en ligne : bouton clair */
  const live = p.locator('[data-ad-live]');
  assert.match(await live.textContent(), /Voir la page en ligne/);
  assert.equal(await live.getAttribute('href'), '/events/' + ID);
  assert.equal(await live.getAttribute('target'), '_blank');
  assert.ok((await live.boundingBox()).height >= 44);
  /* cibles et débordement */
  const petits = await p.$$eval('[data-som], [data-som-suivant], [data-som-precedent]', l => l.filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).length);
  assert.equal(petits, 0, 'cibles ≥ 44 px');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'pas de débordement');
  await p.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/editeur-${largeur}.png` });
  /* tout afficher : retenu */
  await onglets.last().click();
  assert.equal(await p.getAttribute('[data-som-tout]', 'role'), 'switch');
  await p.click('[data-som-tout]');
  assert.ok((await visibles(p)).length >= n - 1);
  assert.equal(await p.evaluate(() => localStorage.getItem('mk-admin-sections')), 'toutes');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('erreur à l’enregistrement : le bloc fautif s’affiche, le champ a le focus', async () => {
  const p = await ouvrir(1280);
  const champ = p.locator('[data-chemin="nom"]');
  await champ.fill('');
  await p.locator('[data-som]').last().click();
  await p.click('[data-ad-action="brouillon"]');
  await p.waitForFunction(() => document.activeElement?.dataset?.chemin === 'nom');
  assert.ok(await champ.isVisible());
  await p.context().close();
});

for (const largeur of [1280, 390]) test(`${largeur} px : le nom de la page ouvre l’arborescence sur place`, async () => {
  const p = await ouvrir(largeur);
  await p.click('[data-pg-changer]');
  const tiroir = p.locator('[data-ad-tiroir-pages]');
  await tiroir.waitFor();
  const ici = tiroir.locator('a[aria-current="page"]');
  await ici.waitFor();
  assert.equal(await ici.getAttribute('href'), '#/page/' + ID);
  assert.ok(await ici.isVisible(), 'dossiers parents ouverts');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  await tiroir.evaluate(e => Promise.all(e.closest('.vz-pan').getAnimations({ subtree: true }).map(a => a.finished)));
  await p.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/tiroir-${largeur}.png` });
  /* clic sur une autre page : elle s'ouvre, le tiroir se ferme */
  await tiroir.locator('a[href="#/page/portimao"]').click();
  await p.waitForFunction(() => location.hash === '#/page/portimao');
  await p.waitForSelector('[data-ad-tiroir-pages]', { state: 'detached' });
  await p.waitForSelector('[data-pe-champs] .mka-section');
  await p.waitForFunction(() => document.querySelector('[data-pg-changer]')?.textContent === 'Portimão');
  /* la liste complète reste à un clic */
  await p.click('[data-pg-changer]');
  await p.click('.vz-pan[open] [data-ad-liste-complete]');
  await p.waitForFunction(() => location.hash === '#/' || location.hash === '');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('Échap ferme le tiroir et rend le focus', async () => {
  const p = await ouvrir(1280);
  await p.click('[data-pg-changer]');
  await p.locator('[data-ad-tiroir-pages] a[aria-current="page"]').waitFor();
  await p.keyboard.press('Escape');
  await p.waitForSelector('[data-ad-tiroir-pages]', { state: 'detached' });
  assert.equal(await p.evaluate(() => document.activeElement?.hasAttribute('data-pg-changer')), true);
  await p.context().close();
});
