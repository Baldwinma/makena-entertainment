// Ventes (dashboard) : chaque commande porte ses releases, ses scans, ses billets annulés et son paiement ;
// chaque code promo de l'admin porte sa remise, son plafond, sa fin et son état.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { normaliser } = createRequire(import.meta.url)('../netlify/functions/lib/ventes-tableau.js');

const definitions = [{ id: 'pt_w', name: 'Welcome Party', date: 'June 5, 2027', currency: 'eur', tiers: [{ name: 'Early Bird', amount: 3000, capacity: 100 }, { name: 'Second Release', amount: 4000, capacity: 200 }] }];

test('commande : releases comptées, scans, annulés et montant annulé, intention de paiement', () => {
  const d = normaliser({ definitions,
    commandes: [{ id: 'o1', stripe_session_id: 's1', stripe_payment_intent_id: 'pi_1', amount_total: 7000, currency: 'eur', quantity: 2, event_name: 'Welcome Party', purchased_at: '2027-01-02T10:00:00Z' }],
    billets: [
      { order_id: 'o1', ticket_id: 'pt_w', ticket_tier_name: 'Early Bird', ticket_tier_amount: 3000, status: 'valid', checked_in: true },
      { order_id: 'o1', ticket_id: 'pt_w', ticket_tier_name: 'Second Release', ticket_tier_amount: 4000, status: 'cancelled', checked_in: false },
    ] });
  const c = d.commandes[0];
  assert.deepEqual(c.releases, [{ nom: 'Early Bird', n: 1 }, { nom: 'Second Release', n: 1, rendus: 1 }]);
  assert.equal(c.scannes, 1);
  assert.equal(c.annules, 1);
  assert.equal(c.rembourse, 4000);
  assert.equal(c.paiement, 'pi_1');
  assert.equal(c.reelle, 2);
});

test('commande sans billet émis : listes vides, zéro', () => {
  const d = normaliser({ definitions, commandes: [{ id: 'o2', amount_total: 3000, currency: 'eur', quantity: 1, event_name: 'Welcome Party', purchased_at: '2027-01-02' }] });
  const c = d.commandes[0];
  assert.deepEqual(c.releases, []);
  assert.equal(c.scannes, 0);
  assert.equal(c.annules, 0);
  assert.equal(c.rembourse, 0);
  assert.equal(c.paiement, '');
});

test('codes promo de l\'admin : remise, plafond, fin, actif ; codes ambassadeurs marqués', () => {
  const d = normaliser({ definitions,
    ambassadeurs: [{ first_name: 'Ana', last_name: 'Silva', discount_code: 'ana10' }],
    codesPromo: [{ code: 'noel', type: 'pourcentage', valeur: 15, max: 50, fin: '2027-01-10', actif: true }] });
  assert.deepEqual(d.codes.find(c => c.code === 'ANA10'), { code: 'ANA10', ambassadeur: 'Ana Silva', source: 'ambassadeur' });
  assert.deepEqual(d.codes.find(c => c.code === 'NOEL'), { code: 'NOEL', ambassadeur: '', source: 'admin', type: 'pourcentage', valeur: 15, max: 50, fin: '2027-01-10', actif: true });
});

test('argent rendu : jamais plus que reçu (remise comprise), remboursement partiel de l’Admin compté même sans billet annulé', () => {
  const o = (id, total) => ({ id, stripe_payment_intent_id: 'pi_' + id, amount_total: total, currency: 'eur', quantity: 2, event_name: 'Welcome Party', purchased_at: '2027-01-02T10:00:00Z' });
  const b = (order_id, status) => ({ order_id, ticket_id: 'pt_w', ticket_tier_name: 'Early Bird', ticket_tier_amount: 3000, status });
  const d = normaliser({ definitions, commandes: [o('tout', 5400), o('moitie', 5400), o('geste', 6000), o('trace', 6000)],
    billets: [b('tout', 'refunded'), b('tout', 'refunded'), b('moitie', 'refunded'), b('moitie', 'valid'), b('geste', 'valid'), b('geste', 'valid'), b('trace', 'refunded'), b('trace', 'valid')],
    remboursements: new Map([['pi_geste', [{ montant: 1000 }]], ['pi_trace', [{ montant: 2500 }, { montant: 300 }]]]) });
  assert.deepEqual(Object.fromEntries(d.commandes.map(c => [c.id, c.rembourse])), { tout: 5400, moitie: 2700, geste: 1000, trace: 2800 });
});
