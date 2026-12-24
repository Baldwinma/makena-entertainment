// Admin sur téléphone (375 px), écrans remplis par les données de test : marges réduites, Médias en 3 colonnes,
// Réglages avec éléments de liste pliés et outils en icônes sur une ligne, champs courts par deux,
// barre « Enregistrer » fine, actions d'un compte sur une ligne, entrées du scan avec l'avatar à côté du nom.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { ROUTES, baseRemplie } from './donnees-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ouvrir = async (ecran, attendre) => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: ROUTES, base: baseRemplie() });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.goto(srv.url + '/admin#/' + ecran);
  await p.waitForSelector(attendre);
  return p;
};
const sansDebord = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const marge = p => p.$eval('.mka-main', m => parseFloat(getComputedStyle(m).paddingLeft));
const tops = (p, sel) => p.$$eval(sel, l => [...new Set(l.filter(x => x.getClientRects().length).map(x => Math.round(x.getBoundingClientRect().top)))]);

test('marges de page à 8 px au plus et aucun débordement, sur chaque écran rempli', async () => {
  for (const [ecran, sel] of [['ventes', '[data-vt]'], ['voyages', '[data-vo-liste]'], ['ambassadeurs', '[data-am-course]'], ['codes', '[data-cp-code]'], ['comptes', '[data-compte]'], ['scan', '.sc-poste'], ['images', '[data-groupe]:not([aria-busy])'], ['reglages/sejours', '[data-rg-sejour]']]) {
    const p = await ouvrir(ecran, sel);
    assert.ok(await marge(p) <= 8, `${ecran} : marge ${await marge(p)}`);
    assert.ok(await sansDebord(p), `${ecran} : pas de débordement`);
    await p.context().close();
  }
});

test('Médias : trois vignettes par ligne', async () => {
  const p = await ouvrir('images', '[data-groupe]:not([aria-busy])');
  await p.click('[data-images-onglet="site"]');
  await p.waitForSelector('[data-tuile]');
  const l = await p.$eval('.mur', m => ({ colonnes: getComputedStyle(m).gridTemplateColumns.split(' ').length, gauches: new Set([...m.children].map(x => Math.round(x.getBoundingClientRect().left))).size }));
  assert.deepEqual(l, { colonnes: 3, gauches: 3 });
  await p.context().close();
});

test('Réglages : un séjour par section, ses champs dans un panneau, outils par deux et suppression en rouge', async () => {
  const p = await ouvrir('reglages/sejours', '[data-rg-sejour]');
  assert.ok(await p.locator('[data-rg-sejour]').count() >= 2);
  assert.equal(await p.isVisible('[data-rg-barre]'), false, 'barre rangée tant que rien ne change');
  await p.click('[data-vz-aller="sejour"] >> nth=0');
  await p.waitForSelector('.vz-pan [data-chemin="code"]');
  const outils = '.vz-pan .rg-ranger button', bts = await p.$$eval(outils, l => l.map(x => ({ t: x.textContent.trim(), w: x.getBoundingClientRect().width, h: x.getBoundingClientRect().height })));
  assert.deepEqual(bts.map(x => x.t), ['Monter', 'Descendre', 'Dupliquer', 'Masquer', 'Supprimer le séjour']);
  assert.ok(bts.every(x => x.w >= 44 && x.h >= 44), JSON.stringify(bts));
  assert.equal((await tops(p, outils)).length, 3, 'quatre outils sur deux lignes, puis Supprimer');
  assert.equal(await p.$eval('.vz-pan [data-element-suppr]:not(.mka-bt)', x => getComputedStyle(x).backgroundColor), 'rgb(196, 40, 28)');
  const paire = await p.$$eval('.vz-pan .mka-champ--court', l => l.slice(0, 2).map(x => x.getBoundingClientRect().width));
  assert.ok(paire.length && paire.every(w => w < 200), 'champs courts à demi-largeur ' + paire);
  await p.context().close();
});

test('Comptes : une personne = un geste, dix cases d’accès sur une ligne ; Scan : avatar à côté du nom', async () => {
  const p = await ouvrir('comptes', '[data-compte="kofi.m"]');
  assert.equal((await tops(p, '[data-compte="kofi.m"] [data-ca]')).length, 1, 'barre d’accès sur une ligne');
  assert.equal(await p.locator('[data-compte="kofi.m"] [data-ca]').count(), 10);
  assert.ok(await p.$eval('[data-compte="kofi.m"]', x => x.tagName === 'BUTTON' && x.getBoundingClientRect().height >= 44));
  await p.context().close();
  const s = await ouvrir('scan', '[data-sc-init]');
  const [a, n] = await s.$eval('[data-sc-recents] li', li => [li.querySelector('.sc-init'), li.querySelector('.sc-qui')].map(x => x.getBoundingClientRect()));
  assert.ok(n.left >= a.right && Math.abs((a.top + a.bottom) / 2 - (n.top + n.bottom) / 2) < 6, 'avatar et nom sur la même ligne');
  await s.context().close();
});
