// Ventes du site pour Makena Business (fonction agent-ventes) : montant réellement payé (codes promo compris),
// achats de test repérés par e-mail, remboursements, aucune donnée personnelle.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { ventesPourMakena, emailsDeTest, traiter } = require('../netlify/functions/lib/agent-ventes.js');

const cmd = (id, o = {}) => ({ id, purchased_at: '2026-12-18T10:00:00Z', customer_email: 'client@example.com', customer_name: 'Jane Doe',
    amount_total: 5000, currency: 'eur', payment_status: 'paid', quantity: 1, event_name: 'Welcome Party', stripe_session_id: 'cs_' + id, ...o });
const billet = (order_id, ticket_id, montant, status = 'valid', event_name = 'Welcome Party') => ({ order_id, ticket_id, event_name, ticket_tier_amount: montant, status });

test('le montant compté est celui payé (code promo), pas le prix de la release', () => {
    const r = ventesPourMakena({ commandes: [cmd('o1', { amount_total: 4000 })], billets: [billet('o1', 'pt27_welcome_party', 5000)] });
    assert.equal(r.orders.length, 1);
    assert.deepEqual(r.orders[0].lines, [{ ticket_id: 'pt27_welcome_party', name: 'Welcome Party', tickets: 1, refunded: 0, amount: 4000, refunded_amount: 0 }]);
    assert.equal(r.orders[0].amount, 4000);
});

test('une commande de plusieurs soirées répartit le montant payé au prorata des prix, au centime près', () => {
    const r = ventesPourMakena({ commandes: [cmd('o2', { amount_total: 10001, quantity: 3 })],
        billets: [billet('o2', 'a', 3000), billet('o2', 'a', 3000), billet('o2', 'b', 4000, 'valid', 'B')] });
    const l = r.orders[0].lines;
    assert.equal(l.reduce((s, x) => s + x.amount, 0), 10001);
    assert.equal(l.find(x => x.ticket_id === 'a').tickets, 2);
    assert.ok(Math.abs(l.find(x => x.ticket_id === 'a').amount - 6000) <= 1);
});

test('les achats des e-mails de test sont marqués test, sans casse ni espaces', () => {
    const tests = emailsDeTest(' Owner@Example.com, other@example.com ;x@y.z ');
    assert.deepEqual([...tests].sort(), ['other@example.com', 'owner@example.com', 'x@y.z']);
    const r = ventesPourMakena({ commandes: [cmd('o3', { customer_email: 'OWNER@example.com ' }), cmd('o4')], billets: [], emailsTest: tests });
    assert.deepEqual(r.orders.map(o => o.test), [true, false]);
});

test('remboursements : partiel puis total, montant remboursé suivi', () => {
    const r = ventesPourMakena({ commandes: [cmd('o5', { amount_total: 6000, quantity: 2 }), cmd('o6')],
        billets: [billet('o5', 'a', 3000, 'refunded'), billet('o5', 'a', 3000), billet('o6', 'a', 5000, 'cancelled')] });
    assert.equal(r.orders[0].status, 'partially_refunded');
    assert.deepEqual(r.orders[0].lines[0], { ticket_id: 'a', name: 'Welcome Party', tickets: 2, refunded: 1, amount: 6000, refunded_amount: 3000 });
    assert.equal(r.orders[1].status, 'refunded');
});

test('aucune donnée personnelle ne sort, identifiant stable et opaque', () => {
    const r = ventesPourMakena({ commandes: [cmd('11111111-2222-4333-8444-555555555555')], billets: [] });
    const s = JSON.stringify(r);
    for (const p of ['client@example.com', 'Jane', 'cs_', '11111111-2222']) assert.ok(!s.includes(p), p);
    assert.match(r.orders[0].id, /^site:[0-9a-f]{32}$/);
    assert.equal(ventesPourMakena({ commandes: [cmd('11111111-2222-4333-8444-555555555555')], billets: [] }).orders[0].id, r.orders[0].id);
});

test('commande non payée ignorée ; commande sans billet garde son nom et sa quantité', () => {
    const r = ventesPourMakena({ commandes: [cmd('o7', { payment_status: 'unpaid' }), cmd('o8', { quantity: 2, event_name: 'Old' })], billets: [] });
    assert.equal(r.orders.length, 1);
    assert.deepEqual(r.orders[0].lines, [{ ticket_id: null, name: 'Old', tickets: 2, refunded: 0, amount: 5000, refunded_amount: 0 }]);
});

test('accès : jeton absent, court ou faux → 401 ; bon jeton → 200 sans lecture des e-mails en sortie', async () => {
    const env = { SITE_AGENT_TOKEN: 'x'.repeat(30), SALES_TEST_EMAILS: 'client@example.com' };
    const lire = async () => ({ commandes: [cmd('o9')], billets: [] });
    assert.equal((await traiter({ httpMethod: 'GET', headers: {} }, { lire, env })).statusCode, 401);
    assert.equal((await traiter({ httpMethod: 'GET', headers: { 'x-agent-token': 'y'.repeat(30) } }, { lire, env })).statusCode, 401);
    assert.equal((await traiter({ httpMethod: 'GET', headers: { 'x-agent-token': 'x' } }, { lire, env: { SITE_AGENT_TOKEN: 'x' } })).statusCode, 401);
    assert.equal((await traiter({ httpMethod: 'POST', headers: { 'x-agent-token': 'x'.repeat(30) } }, { lire, env })).statusCode, 405);
    const ok = await traiter({ httpMethod: 'GET', headers: { 'x-agent-token': 'x'.repeat(30) } }, { lire, env });
    assert.equal(ok.statusCode, 200);
    const corps = JSON.parse(ok.body);
    assert.equal(corps.orders[0].test, true);
    assert.ok(!ok.body.includes('client@example.com'));
});

test('base illisible → 500 sans détail', async () => {
    const env = { SITE_AGENT_TOKEN: 'x'.repeat(30) };
    const r = await traiter({ httpMethod: 'GET', headers: { 'x-agent-token': 'x'.repeat(30) } }, { lire: async () => { throw new Error('secret db detail'); }, env });
    assert.equal(r.statusCode, 500);
    assert.ok(!r.body.includes('secret'));
});
