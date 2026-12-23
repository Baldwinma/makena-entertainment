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
    await p.locator('details.cp-groupe').first().evaluate(d => { d.open = true; });
    await p.check('[data-cp-billet="pt27_boat_party"]');
    await p.fill('#cp-max', '25');
    await p.click('[data-cp-enregistrer]');
    await p.waitForSelector('[data-cp-code="VIP-PT"]');
    const doc = JSON.parse(base.m.get('site:codes_promo').value);
    assert.deepEqual(doc.codes[0], { code: 'VIP-PT', actif: true, type: 'pourcentage', valeur: 20, portee: 'billets', pass: false, destinations: [], billets: [{ id: 'pt27_boat_party' }], fin: null, max: 25, note: '' });
    assert.match(await p.textContent('[data-cp-code="VIP-PT"]'), /Boat Party/);
    assert.match(await p.textContent('[data-cp-code="VIP-PT"]'), /0 \/ 25/);
    await p.click('[data-cp-bascule="VIP-PT"]');
    await p.waitForSelector('[data-cp-code="VIP-PT"][data-cp-etat="off"]');
    assert.match(await p.textContent('[data-cp-code="VIP-PT"]'), /Coupé|Off/);
    assert.equal(JSON.parse(base.m.get('site:codes_promo').value).codes[0].actif, false);
    assert.deepEqual(p.errs, []);
    await p.context().close();
    for (const largeur of [375, 1280]) {
      const q = await ouvrirAdmin(nav, srv, { base, routes, largeur });
      await q.goto(srv.url + '/admin#/codes');
      await q.waitForSelector('[data-cp-code="VIP-PT"]');
      await q.click('[data-cp-modifier="VIP-PT"]');
      await q.waitForSelector('[data-cp-form]');
      assert.ok(await q.isChecked('[data-cp-billet="pt27_boat_party"]'), 'choix gardé à la modification');
      assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'pas de débordement ' + largeur);
      await q.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/codes-${largeur}.png`, fullPage: true });
      assert.deepEqual(q.errs, []);
      await q.context().close();
    }
  } finally { await nav.close(); srv.close(); }
});

test('Codes promo : jauge des utilisations, coupon en direct, saisie reprise, suppression confirmée, bascule refusée remise en place', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  const json = (status, x) => ({ status, contentType: 'application/json', body: JSON.stringify(x) });
  const c = (code, o) => ({ code, actif: true, type: 'pourcentage', valeur: 10, portee: 'tout', pass: false, destinations: [], billets: [], fin: null, max: null, note: '', ...o });
  let panne = false, envois = 0, codes = [c('PLEIN', { max: 50 }), c('LIBRE')];
  try {
    const p = await ouvrirAdmin(nav, srv, { largeur: 390, routes, api: q => {
      if (q.method() === 'GET' && q.url().includes('nom=codes_promo')) return json(200, { contenu: { codes }, version: 'v1', usages: { PLEIN: 20, LIBRE: 3 } });
      if (q.method() !== 'POST') return null;
      envois++; if (panne) return json(500, { error: 'x' });
      codes = JSON.parse(q.postData()).contenu.codes; return json(200, { version: 'v' + envois });
    } });
    await p.goto(srv.url + '/admin#/codes');
    await p.waitForSelector('[data-cp-code="PLEIN"]');
    assert.equal(await p.$eval('[data-cp-code="PLEIN"] .cp-jauge i', x => x.style.width), '40%');
    assert.equal(await p.isVisible('[data-cp-code="LIBRE"] .cp-jauge'), false, 'sans maximum, pas de jauge inventée');
    /* serveur en panne : l'interrupteur revient */
    panne = true; await p.click('[data-cp-bascule="LIBRE"]');
    await p.waitForFunction(() => document.querySelector('[data-cp-bascule="LIBRE"]').getAttribute('aria-checked') === 'true' && !document.querySelector('[data-cp-bascule="LIBRE"]').disabled);
    assert.equal(await p.getAttribute('[data-cp-code="LIBRE"]', 'data-cp-etat'), 'actif'); panne = false;
    /* le coupon suit la saisie ; panneau fermé par erreur : on reprend */
    await p.click('[data-cp-creer]');
    await p.fill('#cp-code', 'neuf-1'); await p.fill('#cp-valeur', '35');
    assert.match(await p.textContent('[data-cp-vif]'), /NEUF-1[\s\S]*−35 %/);
    await p.keyboard.press('Escape');
    await p.click('[data-ad-etat] button');
    assert.equal(await p.inputValue('#cp-code'), 'NEUF-1'); assert.equal(await p.inputValue('#cp-valeur'), '35');
    await p.click('[data-cp-enregistrer]');
    await p.waitForSelector('[data-cp-code="NEUF-1"]');
    assert.deepEqual(await p.$$eval('[data-cp-liste] [data-cp-code]', l => l.map(x => x.dataset.cpCode)), ['NEUF-1', 'PLEIN', 'LIBRE'], 'le nouveau coupon se pose en premier');
    /* supprimer : question qui nomme le code ; « non » ne fait rien */
    let question = ''; const avant = envois;
    await p.click('[data-cp-modifier="LIBRE"]');
    p.once('dialog', d => { question = d.message(); d.dismiss(); });
    await p.click('[data-cp-supprimer]');
    assert.match(question, /LIBRE/); assert.equal(envois, avant);
    p.once('dialog', d => d.accept());
    await p.click('[data-cp-supprimer]');
    await p.waitForFunction(() => !document.querySelector('[data-cp-code="LIBRE"]'));
    assert.deepEqual(codes.map(x => x.code), ['NEUF-1', 'PLEIN']);
    assert.deepEqual(p.errs, []);
    await p.context().close();
  } finally { await nav.close(); srv.close(); }
});
