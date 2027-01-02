// Ventes : un billet de pass annulé (soirée remboursée) compte pour sa part du pass, pas pour le prix entier du pass.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { normaliser } = createRequire(import.meta.url)('../netlify/functions/lib/ventes-tableau.js');

const definitions = [
  { id: 'w', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', tiers: [{ name: 'GA', amount: 5000 }] },
  { id: 'b', name: 'Beach Day', date: 'June 6, 2027', currency: 'eur', tiers: [{ name: 'GA', amount: 4000 }] },
  { id: 'c', name: 'Closing Night', date: 'June 7, 2027', currency: 'eur', tiers: [{ name: 'GA', amount: 6000 }] },
  { id: 'p3', name: '3X Access', date: 'June 5, 2027', currency: 'eur', tiers: [{ name: 'Phase 1', amount: 12000 }], choix: { nombre: 3, soirees: ['w', 'b', 'c'] } },
  { id: 'vip', name: 'VIP Infinite', date: 'June 5, 2027', currency: 'eur', tiers: [{ name: 'VIP', amount: 30000 }], includedEventIds: ['w', 'b', 'c'] },
];
const billet = (order_id, ticket_id, montant, status = 'valid', tier = 'Phase 1') =>
  ({ order_id, ticket_id, ticket_tier_name: tier, ticket_tier_amount: montant, status });

test('3X Access : une soirée annulée = un tiers du prix du pass', () => {
  const d = normaliser({ definitions,
    commandes: [{ id: 'o1', amount_total: 12000, currency: 'eur', quantity: 1, event_name: '3X Access' }],
    billets: [billet('o1', 'w', 12000, 'cancelled'), billet('o1', 'b', 12000), billet('o1', 'c', 12000)] });
  assert.equal(d.commandes[0].rembourse, 4000);
});

test('VIP (soirées incluses) : part = prix ÷ nombre de soirées incluses', () => {
  const d = normaliser({ definitions,
    commandes: [{ id: 'o2', amount_total: 30000, currency: 'eur', quantity: 1, event_name: 'VIP Infinite' }],
    billets: [billet('o2', 'w', 30000, 'cancelled', 'VIP'), billet('o2', 'b', 30000, 'cancelled', 'VIP'), billet('o2', 'c', 30000, 'valid', 'VIP')] });
  assert.equal(d.commandes[0].rembourse, 20000);
});

test('panier mêlé : billet simple annulé = son prix, billet du pass annulé = sa part', () => {
  const d = normaliser({ definitions,
    commandes: [{ id: 'o3', amount_total: 17000, currency: 'eur', quantity: 2, event_name: 'Welcome Party, 3X Access' }],
    billets: [billet('o3', 'w', 5000, 'cancelled', 'GA'), billet('o3', 'w', 12000, 'cancelled'), billet('o3', 'b', 12000), billet('o3', 'c', 12000)] });
  assert.equal(d.commandes[0].rembourse, 5000 + 4000);
});
