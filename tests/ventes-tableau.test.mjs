// Serveur : données du tableau de bord des ventes (destinations, soirées, commandes, voyages, codes).
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { normaliser } = createRequire(import.meta.url)('../netlify/functions/lib/ventes-tableau.js');

const definitions = [
  { id: 'pt_welcome', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', tiers: [{ name: 'Early', amount: 1500, capacity: 20 }, { name: 'Second', amount: 2000, capacity: null }] },
  { id: 'pt_beach', name: 'Beach Day', date: 'June 6, 2027', currency: 'eur', tiers: [{ name: 'GA', amount: 2500, capacity: 50 }] },
  { id: 'pt_vip', name: 'VIP Infinite', date: 'June 5, 2027', currency: 'eur', tiers: [{ name: 'VIP', amount: 30000, capacity: 10 }], includedEventIds: ['pt_welcome', 'pt_beach'] },
  { id: 'old', name: 'Old Party', date: 'May 1, 2025', currency: 'usd', tiers: [{ name: 'GA', amount: 1000, capacity: null }] },
];
const pages = [
  { _id: 'portimao', ville: 'Portimão', titre: 'Makena returns', evenements: [{ billet_id: 'pt_welcome', autres_billets: [{ billet_id: 'pt_beach' }] }], packages: { liste: [{ billet_id: 'pt_vip' }] } },
];

test('destinations depuis les pages, type pass, date ISO, prix et capacités', () => {
  const d = normaliser({ definitions, pages });
  assert.deepEqual(d.destinations, [{ id: 'portimao', nom: 'Portimão' }, { id: 'autres', nom: 'Autres' }], 'les billets sans page vont dans Autres');
  const vip = d.evenements.find(e => e.id === 'pt_vip');
  assert.deepEqual([vip.destination, vip.type, vip.date, vip.devise], ['portimao', 'pass', '2027-06-05', 'eur']);
  assert.deepEqual(d.evenements.find(e => e.id === 'pt_welcome').prix, [{ nom: 'Early', montant: 1500, capacite: 20 }, { nom: 'Second', montant: 2000, capacite: null }]);
  assert.equal(d.evenements.find(e => e.id === 'old').destination, 'autres');
});

test('commandes : soirée par nom ou par billet, quantité réelle comptée sur les billets émis, code promo et remise', () => {
  const d = normaliser({ definitions, pages,
    commandes: [
      { id: 'o1', stripe_session_id: 'cs_1', customer_name: 'Ana', customer_email: 'a@x.io', amount_total: 30000, currency: 'eur', quantity: 1, event_name: 'VIP Infinite', purchased_at: '2026-12-01T10:00:00Z' },
      { id: 'o2', stripe_session_id: 'cs_2', customer_name: 'Bo', customer_email: 'b@x.io', amount_total: 1500, currency: 'eur', quantity: 1, event_name: 'Ancien nom', purchased_at: '2026-12-02T10:00:00Z' },
      { id: 'o3', stripe_session_id: 'cs_3', amount_total: 30000, currency: 'eur', quantity: 2, event_name: 'VIP Infinite', purchased_at: '2026-12-03T10:00:00Z' },
    ],
    billets: [{ order_id: 'o1', ticket_id: 'pt_vip' }, { order_id: 'o1', ticket_id: 'pt_vip' }, { order_id: 'o1', ticket_id: 'pt_vip' }, { order_id: 'o2', ticket_id: 'pt_welcome' }],
    ventesAmb: [{ stripe_session_id: 'cs_1', discount_code: 'ana10', discount_amount_cents: 3000 }],
    ambassadeurs: [{ discount_code: 'ANA10', first_name: 'Ana', last_name: 'Lima' }],
  });
  const [o1, o2, o3] = d.commandes;
  assert.deepEqual([o1.evenement, o1.reelle, o1.code, o1.remise, o1.montant], ['pt_vip', 3, 'ANA10', 3000, 30000]);
  assert.deepEqual([o2.evenement, o2.reelle, o2.soiree], ['pt_welcome', 1, 'Ancien nom'], 'billet émis retrouve la soirée');
  assert.equal(o3.reelle, 4, 'sans billet émis : quantité × soirées du pass');
  assert.deepEqual(d.codes, [{ code: 'ANA10', ambassadeur: 'Ana Lima', source: 'ambassadeur' }]);
});

test('voyages : séjour, personnes, montants payés et restants', () => {
  const d = normaliser({ definitions, pages, sejours: { AS2027: 'Afriskii 2027' }, reservations: [
    { id: 'b1', booking_ref: 'AS-1', trip_id: 'AS2027', price_per_person: 30000, guest_count: 2, deposit_total: 10000, payment_status: 'paid', payment_type: 'deposit', balance_paid_total: 0, primary_first_name: 'Dee', primary_last_name: 'K', primary_email: 'd@x.io', created_at: '2026-12-05T10:00:00Z', paid_at: '2026-12-05T11:00:00Z' },
    { id: 'b2', booking_ref: 'AS-2', trip_id: 'AS2027', price_per_person: 30000, guest_count: 1, payment_status: 'pending', created_at: '2026-12-06T10:00:00Z' },
  ] });
  assert.deepEqual(d.voyages.map(v => [v.ref, v.nomSejour, v.personnes, v.total, v.paye, v.statut, v.date, v.nom]),
    [['AS-1', 'Afriskii 2027', 2, 60000, 10000, 'paye', '2026-12-05T11:00:00Z', 'Dee K'], ['AS-2', 'Afriskii 2027', 1, 30000, 0, 'attente', '2026-12-06T10:00:00Z', '']]);
});

test('codes promo admin : remise lue sur les usages, code listé sans ambassadeur', () => {
  const d = normaliser({ definitions, pages,
    commandes: [{ id: 'o9', stripe_session_id: 'cs_9', amount_total: 1350, currency: 'eur', quantity: 1, event_name: 'Welcome Party', purchased_at: '2026-12-04T10:00:00Z' }],
    promoUsages: [{ key: 'site:promo-usage:SUMMER10:cs_9', value: JSON.stringify({ code: 'SUMMER10', session: 'cs_9', remise: 150 }) }, { key: 'site:promo-usage:X:cs_z', value: '{oups' }],
    codesPromo: [{ code: 'SUMMER10' }],
  });
  assert.deepEqual([d.commandes[0].code, d.commandes[0].remise], ['SUMMER10', 150]);
  assert.deepEqual(d.codes.map(c => [c.code, c.ambassadeur, c.source]), [['SUMMER10', '', 'admin']]);
});

test('commandes : source de la pub lue par session, vide sans source', () => {
  const d = normaliser({ definitions, pages,
    commandes: [
      { id: 'o1', stripe_session_id: 'cs_1', amount_total: 1500, currency: 'eur', quantity: 1, event_name: 'Welcome Party', purchased_at: '2026-12-01T10:00:00Z' },
      { id: 'o2', stripe_session_id: 'cs_2', amount_total: 1500, currency: 'eur', quantity: 1, event_name: 'Welcome Party', purchased_at: '2026-12-01T10:00:00Z' },
    ],
    sources: [{ key: 'site:source:cs_1', value: JSON.stringify({ source: 'instagram', medium: 'paid', campagne: 'welcome' }) }] });
  assert.deepEqual([d.commandes[0].source, d.commandes[0].campagne], ['instagram', 'welcome']);
  assert.deepEqual([d.commandes[1].source, d.commandes[1].campagne], ['', '']);
});
