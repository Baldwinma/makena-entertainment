// Comptes refondus : cartes par personne (initiales, rôle, statut), rôles expliqués à côté du formulaire d'ajout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { baseMemoire } from './aide-admin.mjs';

const require = createRequire(import.meta.url);
const comptes = require('../netlify/functions/lib/comptes.js');

test('Comptes : cartes avec initiales, pastille de statut, rôles en cartes ; 375 et 1280 sans débordement', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    comptes.viderCache();
    const base = baseMemoire();
    const p0 = await ouvrirAdmin(nav, srv, { base });
    await p0.goto(srv.url + '/admin#/comptes');
    await p0.waitForSelector('#co-ajout');
    await p0.fill('#co-nom', 'ama.k'); await p0.fill('#co-mdp', 'mot-de-passe-ama-123');
    await p0.click('#co-ajout [type=submit]');
    await p0.waitForSelector('[data-compte="ama.k"]');
    await p0.context().close();
    for (const largeur of [1280, 375]) {
      const p = await ouvrirAdmin(nav, srv, { base, largeur });
      await p.goto(srv.url + '/admin#/comptes');
      await p.waitForSelector('.ad-co-carte[data-compte="ama.k"]');
      assert.equal(await p.textContent('[data-compte="ama.k"] [data-co-init]'), 'AK');
      assert.match(await p.textContent('[data-compte="ama.k"] [data-co-statut]'), /actif/i);
      assert.equal(await p.locator('[data-co-role-carte]').count(), 3);
      assert.ok(await p.locator('.ad-co-carte').count() >= 1);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await p.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/comptes-${largeur}.png` });
      assert.deepEqual(p.errs, []);
      await p.context().close();
    }
  } finally { await nav.close(); srv.close(); }
});
