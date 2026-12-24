// Réglages › Invitations : soirées où le code FREE est valable (toutes, destination de l'ami, destinations ou
// soirées choisies par cases à cocher) et durée de validité, à 375 et 1280.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { baseMemoire } from './aide-admin.mjs';

const require = createRequire(import.meta.url);
const inv = require('../netlify/functions/lib/invitations.js');
const TICKETS = [
  { id: 'pt_welcome', name: 'Welcome Party', date: '2027-07-30', tiers: [] },
  { id: 'pt_closing', name: 'Closing Night', date: '2027-08-03', tiers: [] },
  { id: 'pt_pass3', name: '3X Access', pass: true, tiers: [] },
];

test('Réglages › Invitations : choisir « soirées choisies » montre les cases (sans les pass), enregistre la liste ; validité', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    for (const largeur of [375, 1280]) {
      const base = baseMemoire();
      const p = await ouvrirAdmin(nav, srv, { base, largeur, routes: { '**/.netlify/functions/admin-ticket-config*': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ tickets: TICKETS }) }) } });
      await p.goto(srv.url + '/admin#/reglages/invitations');
      await p.waitForSelector('[data-rg="invitations"] [data-chemin="portee"]');
      /* « toutes » par défaut : pas de cases */
      assert.equal(await p.inputValue('[data-chemin="portee"]'), 'tout');
      assert.equal(await p.isVisible('[data-chemin="billets"]'), false);
      assert.equal(await p.isVisible('[data-chemin="destinations"]'), false);
      await p.selectOption('[data-chemin="portee"]', 'billets');
      await p.waitForSelector('[data-chemin="billets"]:visible');
      const noms = await p.locator('[data-chemin="billets"] label').allTextContents();
      assert.ok(noms.some(x => /Closing Night/.test(x)) && !noms.some(x => /3X Access/.test(x)), noms.join(' | '));
      await p.check('[data-case="billets"][value="pt_closing"]');
      assert.match(await p.textContent('[data-chemin="billets"] legend'), /1 choisi/);
      await p.fill('[data-chemin="validite_mois"]', '6');
      await p.click('[data-ad-action="reglage"]');
      await p.waitForFunction(() => /tout est enregistré/i.test(document.querySelector('[data-rg-etat]')?.textContent || ''));
      const v = inv.normaliser(JSON.parse((await base.lire(inv.CLE)).value));
      assert.deepEqual([v.portee, v.billets, v.validite_mois], ['billets', ['pt_closing'], 6]);
      /* cases ≥ 44px de haut, pas de débordement */
      const h = await p.locator('[data-chemin="billets"] label.mka-case').evaluateAll(l => l.map(x => x.getBoundingClientRect().height));
      assert.ok(h.every(x => x >= 44), String(h));
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      /* nom et date séparés, date lisible ; ligne cochée teintée */
      assert.equal(await p.textContent('[data-chemin="billets"] label:has([value="pt_closing"]) .mka-case-nom'), 'Closing Night');
      assert.match(await p.textContent('[data-chemin="billets"] label:has([value="pt_closing"]) .mka-case-detail'), /2027/);
      const fonds = await p.locator('[data-chemin="billets"] label.mka-case').evaluateAll(l => l.map(x => getComputedStyle(x).backgroundColor));
      assert.notEqual(fonds[0], fonds[1]);
      await p.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/invit-portee-${largeur}.png`, fullPage: true });
      await p.locator('[data-chemin="billets"]').screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/invit-cases-${largeur}.png` });
      /* retour à « toutes » : cases cachées */
      await p.selectOption('[data-chemin="portee"]', 'tout');
      assert.equal(await p.isVisible('[data-chemin="billets"]'), false);
      assert.deepEqual(p.errs, []);
      await p.context().close();
    }
  } finally { await nav.close(); srv.close(); }
});
