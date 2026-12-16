// L2 : chaque carte de pass montre son prix par entrée (prix du pass ÷ nombre de soirées, sans frais),
// rendu par le serveur puis suivi par le script quand la release change.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const palier = (id, name, amount, o = {}) => ({ id, name, amount, currency: 'eur', soldOut: false, lowInventory: false, active: false, ...o });
const DISPO = { events: [
  { ticketId: 'pt27_pass_3', soldOut: false, tiers: [palier('r1', 'Community Release', 3900, { soldOut: true }), palier('r2', 'Early Bird', 6000, { active: true })] },
].map(v => ({ ...v, activeTier: v.tiers.find(t => t.active) || null })) };

test('rendu : prix par entrée sur chaque pass', async () => {
  const h = await rendu('/afronation');
  const cartes = h.split('<article class="pk-c').slice(1);
  assert.equal(cartes.length, 3);
  for (const c of cartes) assert.match(c, /<span class="pk-pe">€\d+ per party<\/span>/, c.slice(0, 120));
  assert.match(cartes[0], /data-pass="pt27_pass_3"[\s\S]*<span class="pk-pe">€13 per party<\/span>/, '€39 ÷ 3');
});

test('script : le prix par entrée suit la release en cours, sans débordement à 375', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DISPO) }));
  const p = await ctx.newPage();
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await p.waitForFunction(() => document.querySelector('[data-pass="pt27_pass_3"] .pk-px b').textContent === '€60');
  const r = await p.evaluate(() => { const c = document.querySelector('[data-pass="pt27_pass_3"]'), pe = c.querySelector('.pk-pe');
    return { pe: pe.textContent, fs: parseFloat(getComputedStyle(pe).fontSize), over: document.documentElement.scrollWidth > document.documentElement.clientWidth }; });
  assert.equal(r.pe, '€20 per party');
  assert.ok(r.fs >= 12);
  assert.equal(r.over, false);
  await ctx.close();
});
