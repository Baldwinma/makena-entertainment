// Écran « Codes promo » de l'admin : créer un code limité à des billets choisis, le retrouver dans la liste,
// le désactiver ; erreurs claires ; 375 et 1280 sans débordement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseMemoire } from './aide-admin.mjs';

const TICKETS = { tickets: [
  { id: 'pt27_welcome_party', name: 'Welcome Party', currency: 'eur', tiers: [] },
  { id: 'pt27_boat_party', name: 'Boat Party', currency: 'eur', tiers: [] },
  { id: 'dc_welcome_party', name: 'DC Welcome Party', currency: 'usd', tiers: [] },
] };
const routes = { '**/.netlify/functions/admin-ticket-config*': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(TICKETS) }) };

test('Codes promo : création limitée à des billets, liste, désactivation, erreurs', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const base = baseMemoire();
    const p = await ouvrirAdmin(nav, srv, { base, routes });
    await p.goto(srv.url + '/admin#/codes');
    await p.waitForSelector('[data-cp-vide]');
    assert.ok(await p.locator('[data-ad-ecran="codes"]').count(), 'lien dans le menu');
    await p.click('[data-cp-creer]');
    await p.fill('#cp-code', 'vip-pt');
    assert.equal(await p.inputValue('#cp-code'), 'VIP-PT', 'mis en majuscules');
    await p.check('input[name=cp-portee][value=billets]');
    await p.click('[data-cp-enregistrer]');
    assert.match(await p.textContent('#cp-billets-err'), /au moins un billet|at least one ticket/i);
    /* pourcentage : barre glissante 1 → 100 %, valeur affichée en direct ; montant : case à remplir */
    assert.deepEqual(await p.$eval('#cp-valeur', i => [i.type, i.min, i.max, i.step, i.value]), ['range', '1', '100', '1', '10']);
    await p.fill('#cp-valeur', '100');
    assert.match(await p.textContent('#cp-valeur-sortie'), /^100\s?%$/);
    await p.focus('#cp-valeur'); await p.keyboard.press('ArrowLeft');
    assert.match(await p.textContent('#cp-valeur-sortie'), /^99\s?%$/, 'clavier : flèches');
    await p.check('input[name=cp-type][value=montant]');
    assert.equal(await p.$eval('#cp-valeur', i => i.type), 'number');
    assert.ok(await p.$eval('#cp-valeur-sortie', o => o.hidden), 'pas de % pour un montant');
    await p.check('input[name=cp-type][value=pourcentage]');
    assert.equal(await p.$eval('#cp-valeur', i => i.type), 'range');
    await p.fill('#cp-valeur', '20');
    assert.match(await p.textContent('#cp-valeur-sortie'), /^20\s?%$/);
    await p.locator('details.ad-cp-dest').first().evaluate(d => { d.open = true; });
    await p.check('[data-cp-billet="pt27_boat_party"]');
    await p.fill('#cp-max', '25');
    await p.click('[data-cp-enregistrer]');
    await p.waitForSelector('[data-cp-code="VIP-PT"]');
    const doc = JSON.parse(base.m.get('site:codes_promo').value);
    assert.deepEqual(doc.codes[0], { code: 'VIP-PT', actif: true, type: 'pourcentage', valeur: 20, portee: 'billets', pass: false, destinations: [], billets: [{ id: 'pt27_boat_party' }], fin: null, max: 25, note: '' });
    assert.match(await p.textContent('[data-cp-code="VIP-PT"]'), /Boat Party/);
    assert.match(await p.textContent('[data-cp-code="VIP-PT"]'), /0 \/ 25/);
    await p.click('[data-cp-code="VIP-PT"] .ad-actions button:nth-child(2)');
    await p.waitForSelector('[data-cp-code="VIP-PT"] [data-cp-etat="off"]');
    assert.equal(JSON.parse(base.m.get('site:codes_promo').value).codes[0].actif, false);
    assert.deepEqual(p.errs, []);
    await p.context().close();
    for (const largeur of [375, 1280]) {
      const q = await ouvrirAdmin(nav, srv, { base, routes, largeur });
      await q.goto(srv.url + '/admin#/codes');
      await q.waitForSelector('[data-cp-code="VIP-PT"]');
      await q.click('[data-cp-modifier="VIP-PT"]');
      await q.waitForSelector('.ad-cp-form');
      assert.ok(await q.isChecked('[data-cp-billet="pt27_boat_party"]'), 'choix gardé à la modification');
      assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'pas de débordement ' + largeur);
      await q.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/codes-${largeur}.png`, fullPage: true });
      assert.deepEqual(q.errs, []);
      await q.context().close();
    }
  } finally { await nav.close(); srv.close(); }
});
