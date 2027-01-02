// Admin, contrôle des écrans : soirées de même nom rangées à part, pluriels, pastille à côté du titre, scan sans soirée choisie.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { baseRemplie, ROUTES } from './donnees-admin.mjs';
const { normaliser } = createRequire(import.meta.url)('../netlify/functions/lib/ventes-tableau.js');
let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });

const definitions = [
  { id: 'pt27_welcome', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', tiers: [{ id: 'tier_1', name: 'Early', amount: 1500 }] },
  { id: 'brunch_6', name: 'Brunch', date: 'June 6, 2027', currency: 'eur', tiers: [{ id: 'tier_1', name: 'Early', amount: 1500 }] },
  { id: 'brunch_13', name: 'Brunch', date: 'June 13, 2027', currency: 'eur', tiers: [{ id: 'tier_1', name: 'Early', amount: 1500 }] },
  { id: 'welcome_party', name: 'Welcome Party', date: 'June 30, 2026', currency: 'usd', tiers: [{ id: 'tier_1', name: 'GA', amount: 3000 }] },
  { id: 'pass', name: 'Pass', date: 'June 5, 2027', currency: 'eur', tiers: [{ id: 'p', name: 'P', amount: 3900 }], includedEventIds: ['pt27_welcome', 'brunch_6'] },
];
const cmd = (id, event_name, purchased_at, plus = {}) => ({ id, event_name, purchased_at, amount_total: 1500, currency: 'eur', quantity: 1, ...plus });

test('ventes : deux soirées du même nom ne se mélangent pas, le billet émis décide, sinon la date d’achat', () => {
  const d = normaliser({ definitions, commandes: [
    cmd('a', 'Welcome Party', '2026-12-20T10:00:00Z'), cmd('b', 'Welcome Party', '2026-06-01T10:00:00Z'), cmd('c', 'Brunch', '2026-12-20T10:00:00Z'), cmd('d', 'Brunch', '2026-12-20T10:00:00Z'), cmd('e', 'Pass', '2026-12-20T10:00:00Z'),
    cmd('f', 'Welcome Party', '2026-12-20T10:00:00Z'), cmd('g', 'Welcome Party', '2026-06-01T10:00:00Z')],
  billets: [{ order_id: 'a', ticket_id: 'pt27_welcome' }, { order_id: 'b', ticket_id: 'welcome_party' }, { order_id: 'c', ticket_id: 'brunch_6' }, { order_id: 'd', ticket_id: 'brunch_13' }, { order_id: 'e', ticket_id: 'pt27_welcome' }, { order_id: 'e', ticket_id: 'brunch_6' }] });
  assert.deepEqual(d.commandes.map(c => c.evenement), ['pt27_welcome', 'welcome_party', 'brunch_6', 'brunch_13', 'pass', 'pt27_welcome', 'welcome_party']);
});

const ouvrir = (largeur, hash) => ouvrirAdmin(nav, srv, { largeur, base: baseRemplie(), routes: ROUTES }).then(async p => { await p.goto(srv.url + '/admin#/' + hash); await p.reload(); return p; });

test('ventes : la pastille d’une destination reste sur la ligne de son titre ; un seul élément s’écrit au singulier', async () => {
  for (const largeur of [375, 1280]) {
    const p = await ouvrir(largeur, 'ventes');
    await p.click('[data-vt-onglet="soirees"]');
    await p.waitForSelector('.vz-sec-t h2 > .vz-pt');
    await p.waitForTimeout(500);
    const ecarts = await p.$$eval('.vz-sec-t h2 > .vz-pt', l => l.map(x => { const a = x.getBoundingClientRect(), t = x.nextElementSibling?.getBoundingClientRect(); return { texte: x.parentElement.textContent, dedans: !t || (a.top >= t.top - 1 && a.bottom <= t.bottom + 1 && a.right <= t.left + 1), deborde: !!t && t.right > x.parentElement.getBoundingClientRect().right + 1 }; }));
    assert.ok(ecarts.length); assert.deepEqual(ecarts.filter(e => !e.dedans || e.deborde), [], 'à ' + largeur);
    for (const o of ['soirees', 'clients']) { await p.click(`[data-vt-onglet="${o}"]`); await p.waitForTimeout(400); assert.doesNotMatch(await p.innerText('main'), /(^|[^\d\s,.])\s*\b1 (commandes|réservations|billets)\b/m, o); }
    assert.deepEqual(p.errs, []); await p.context().close();
  }
});

test('scan : sans soirée choisie, les listes demandent de choisir au lieu de dire que personne n’est entré', async () => {
  const p = await ouvrir(375, 'scan');
  await p.waitForSelector('[data-sc-recents] li');
  await p.selectOption('#sc-soiree', '');
  assert.match(await p.innerText('[data-sc-recents]'), /Choisissez la soirée/);
  await p.click('[data-sc-onglet="acheteurs"]');
  assert.match(await p.innerText('#sc-vue'), /Choisissez la soirée/);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('ventes : une phase vendue au-delà de ses places garde sa barre dans le panneau ; « 1 billet » dans la fiche', async () => {
  const p = await ouvrir(375, 'ventes');
  const r = await p.evaluate(async () => {
    const { barre } = await import('/assets/admin/ventes-pieces.js'); 
    const d = document.createElement('div'); d.style.width = '200px'; d.append(barre(24, 20)); document.body.append(d); await new Promise(f => setTimeout(f, 900));
    return { large: d.querySelector('i').getBoundingClientRect().width };
  });
  assert.ok(r.large <= 200.5, 'barre de ' + r.large);
  await p.click('[data-vt-onglet="commandes"]');
  for (const b of await p.$$('[data-vc-liste] button')) { await b.evaluate(x => x.click()); await p.waitForTimeout(150); assert.doesNotMatch(await p.evaluate(() => [...document.querySelectorAll('.vz-trio > div')].map(x => x.innerText.replace(/\s+/g, ' ')).join('|')), /(^|\|)1 (billets|commandes|personnes|réservations)/); await p.keyboard.press('Escape'); await p.waitForTimeout(100); }
  assert.deepEqual(p.errs, []); await p.context().close();
});
