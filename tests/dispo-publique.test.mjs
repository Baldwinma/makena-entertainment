// Disponibilité publique (/ticket-availability) : jamais de chiffres de vente ni de stock.
// Seulement prix, release en cours, épuisé, « presque parti », part restante arrondie (5 %) et rang de popularité.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';
const require = createRequire(import.meta.url);

const cat = require('../netlify/functions/lib/ticket-catalog.js');
const nom = id => cat.getTicketDefinition(id).name;
const vendu = (n, o) => Array.from({ length: n }, () => ({ status: 'valid', ticket_tier_id: 'tier_1', ...o }));
async function lire() {
  process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://x.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'k';
  utiliserBase(fausseBase({
    event_tickets: [
      ...vendu(7, { event_name: nom('pt27_welcome_party'), ticket_id: 'pt27_welcome_party' }),
      ...vendu(20, { event_name: nom('pt27_brunch_day_party_june_6'), ticket_id: 'pt27_brunch_day_party_june_6' }),
    ],
    event_ticket_reservations: [],
    ticket_config_overrides: [{ ticket_id: 'pt27_welcome_party', tier_id: 'tier_1', price_cents: 1500, capacity: 50 }],
    app_settings: [],
  }));
  const { handler } = require('../netlify/functions/ticket-availability.js');
  const r = await handler({ httpMethod: 'GET' });
  assert.equal(r.statusCode, 200);
  return JSON.parse(r.body).events;
}

test('aucun chiffre de vente ni de stock dans la réponse publique', async () => {
  const evs = await lire();
  const cles = new Set();
  const voir = o => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { cles.add(k); voir(v); } };
  voir(evs);
  for (const k of ['sold', 'remaining', 'capacity', 'reserved', 'date', 'time', 'location']) assert.ok(!cles.has(k), `clé ${k} exposée`);
});

test('ce que la page utilise reste là : prix, release en cours, épuisé, part restante arrondie', async () => {
  const w = (await lire()).find(e => e.ticketId === 'pt27_welcome_party');
  assert.equal(w.soldOut, false);
  assert.equal(w.activeTier.id, 'tier_1');
  assert.equal(w.activeTier.amount, 1500);
  assert.equal(w.activeTier.reste, 85, '43 restants sur 50 → 86 % → 85 %');
  const t = w.tiers[0];
  for (const k of ['id', 'name', 'amount', 'currency', 'soldOut', 'active', 'lowInventory']) assert.ok(k in t, k);
});

test('rang de popularité : 1 = le plus vendu, rien sans vente', async () => {
  const evs = await lire();
  const rang = id => evs.find(e => e.ticketId === id).rang;
  assert.equal(rang('pt27_brunch_day_party_june_6'), 1);
  assert.equal(rang('pt27_welcome_party'), 2);
  assert.equal(evs.filter(e => e.rang).length, 2);
});
