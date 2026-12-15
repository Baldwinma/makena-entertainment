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
const marge = p => p.$eval('.ad-main', m => parseFloat(getComputedStyle(m).paddingLeft));
const tops = (p, sel) => p.$$eval(sel, l => [...new Set(l.filter(x => x.getClientRects().length).map(x => Math.round(x.getBoundingClientRect().top)))]);

test('marges de page à 8 px au plus et aucun débordement, sur chaque écran rempli', async () => {
  for (const [ecran, sel] of [['ventes', '[data-vd]'], ['voyages', '.ad-section'], ['ambassadeurs', '.ad-classement'], ['codes', '.ad-cp-carte'], ['comptes', '.ad-co-carte'], ['scan', '.ad-sc-poste'], ['images', '.ad-tuile'], ['reglages', '[data-element]']]) {
    const p = await ouvrir(ecran, sel);
    assert.ok(await marge(p) <= 8, `${ecran} : marge ${await marge(p)}`);
    assert.ok(await sansDebord(p), `${ecran} : pas de débordement`);
    await p.context().close();
  }
});

test('Médias : trois vignettes par ligne', async () => {
  const p = await ouvrir('images', '.ad-tuile');
  const l = await p.$$eval('[data-groupe="site"] .ad-tuile', t => t.slice(0, 3).map(x => Math.round(x.getBoundingClientRect().top)));
  assert.equal(new Set(l).size, 1, 'trois premières vignettes sur la même ligne ' + l);
  await p.context().close();
});

test('Réglages : éléments pliés, outils en icônes sur une ligne (nom gardé), champs courts par deux, barre fine', async () => {
  const p = await ouvrir('reglages', '[data-element] > summary');
  assert.ok(await p.$$eval('[data-liste] > [data-element]', l => l.length >= 2 && l.every(d => d.tagName === 'DETAILS' && !d.open)), 'séjours pliés');
  const barre = await p.$eval('.ad-barre', x => x.getBoundingClientRect().height);
  assert.ok(barre <= 56, 'barre Enregistrer fine : ' + barre);
  await p.click('[data-element] > summary');
  const el = '[data-element][open] > .ad-el-outils .ad-bt';
  assert.equal((await tops(p, el)).length, 1, 'outils sur une seule ligne');
  const bts = await p.$$eval(el, l => l.map(x => ({ t: x.textContent.trim(), w: x.getBoundingClientRect().width, h: x.getBoundingClientRect().height, fs: parseFloat(getComputedStyle(x).fontSize) })));
  assert.deepEqual(bts.map(x => x.t), ['Monter', 'Descendre', 'Dupliquer', 'Masquer', 'Supprimer'], 'le texte reste le nom des boutons');
  assert.ok(bts.every(x => x.w >= 44 && x.fs === 0), 'icônes seules, 44 px de large ' + JSON.stringify(bts));
  assert.ok(await p.$eval('[data-element][open] [data-element-suppr]', x => x.classList.contains('ad-bt--danger')), 'Supprimer en rouge');
  const paire = await p.$$eval('[data-element][open] .ad-champ--court', l => l.slice(0, 2).map(x => x.getBoundingClientRect().width));
  assert.ok(paire.length && paire.every(w => w < 200), 'champs courts à demi-largeur ' + paire);
  await p.context().close();
});

test('Comptes : actions sur une ligne ; Scan : avatar à côté du nom', async () => {
  const p = await ouvrir('comptes', '.ad-co-carte');
  assert.equal((await tops(p, '[data-compte="kofi.m"] .ad-co-bas .ad-actions .ad-bt')).length, 1, 'actions du compte sur une ligne');
  await p.context().close();
  const s = await ouvrir('scan', '[data-sc-init]');
  const [a, n] = await s.$eval('[data-sc-recents] li', li => [li.querySelector('.ad-sc-init'), li.querySelector('.ad-sc-qui-n')].map(x => x.getBoundingClientRect()));
  assert.ok(n.left >= a.right && Math.abs((a.top + a.bottom) / 2 - (n.top + n.bottom) / 2) < 6, 'avatar et nom sur la même ligne');
  await s.context().close();
});
