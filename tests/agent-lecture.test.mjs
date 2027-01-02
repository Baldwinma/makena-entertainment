// Lecture des ventes pour les agents IA de Makena Business (fonction agent-lecture).
import './horloge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { resumerPourAgent, traiter, JETON_MIN } = require('../netlify/functions/lib/agent-lecture.js');

const BON = 'x'.repeat(JETON_MIN + 8);
const DEFS = [
    { id: 'portimao_welcome_2027', name: 'Welcome Party Portimão 2027', date: 'June 5, 2027', currency: 'eur',
      tiers: [{ id: 'tier_1', name: 'Early Bird', amount: 2500, capacity: 100 }, { id: 'tier_2', name: 'Release 2', amount: 3500, capacity: 200 }] },
    { id: 'paris_fdlm_2027', name: 'Fête de la Musique 2027', date: 'June 21, 2027', currency: 'eur',
      tiers: [{ id: 'general', name: 'General Admission', amount: 2000, capacity: null }] },
];
const COMMANDES = [
    { id: 1, purchased_at: '2026-12-19T10:00:00Z', customer_email: 'a@b.c', customer_name: 'Ana' },
    { id: 2, purchased_at: '2026-12-20T09:00:00Z' },
];
const BILLETS = [
    { order_id: 1, ticket_id: 'portimao_welcome_2027', ticket_tier_id: 'tier_1', ticket_tier_amount: 2500, status: 'valid', holder_email: 'a@b.c', holder_name: 'Ana' },
    { order_id: 1, ticket_id: 'portimao_welcome_2027', ticket_tier_id: 'tier_1', ticket_tier_amount: 2500, status: 'valid' },
    { order_id: 2, ticket_id: 'portimao_welcome_2027', ticket_tier_id: 'tier_2', ticket_tier_amount: 3500, status: 'valid' },
    { order_id: 2, ticket_id: 'portimao_welcome_2027', ticket_tier_id: 'tier_2', ticket_tier_amount: 3500, status: 'refunded' },
    { order_id: 99, ticket_id: 'portimao_welcome_2027', ticket_tier_id: 'tier_2', ticket_tier_amount: 3500, status: 'valid' },
];
const MAINTENANT = Date.parse('2026-12-20T12:00:00Z');

const lecture = (over = {}) => async () => ({ definitions: DEFS, commandes: COMMANDES, billets: BILLETS, ...over });
const requete = (jeton, methode = 'GET') => ({ httpMethod: methode, headers: jeton == null ? {} : { 'x-agent-token': jeton } });

test('sold, revenue, releases and days come from valid tickets of paid orders only', () => {
    const r = resumerPourAgent({ definitions: DEFS, commandes: COMMANDES, billets: BILLETS, maintenant: MAINTENANT });
    const e = r.events.find(x => x.slug === 'portimao_welcome_2027');
    assert.equal(r.generated_at, '2026-12-20T12:00:00.000Z');
    assert.equal(e.name, 'Welcome Party Portimão 2027');
    assert.equal(e.date, '2027-06-05');
    assert.equal(e.capacity, 300);
    assert.equal(e.sold, 3);
    assert.equal(e.revenue, 8500);
    assert.equal(e.currency, 'eur');
    assert.deepEqual(e.releases, [
        { id: 'tier_1', name: 'Early Bird', price: 2500, quantity: 100, sold: 2, remaining: 98, active: true, seuil: null, sold_last_7d: 2 },
        { id: 'tier_2', name: 'Release 2', price: 3500, quantity: 200, sold: 1, remaining: 199, active: false, seuil: null, sold_last_7d: 1 },
    ]);
    assert.deepEqual(e.days, [{ date: '2026-12-19', sold: 2, revenue: 5000 }, { date: '2026-12-20', sold: 1, revenue: 3500 }]);
});

test('an event without sales is listed with zero sold and an unknown capacity stays null', () => {
    const r = resumerPourAgent({ definitions: DEFS, commandes: COMMANDES, billets: BILLETS, maintenant: MAINTENANT });
    const e = r.events.find(x => x.slug === 'paris_fdlm_2027');
    assert.equal(e.sold, 0);
    assert.equal(e.capacity, null);
    assert.deepEqual(e.days, []);
});

test('response has no personal field', async () => {
    const r = await traiter(requete(BON), { env: { SITE_AGENT_TOKEN: BON }, lire: lecture(), maintenant: MAINTENANT });
    assert.equal(r.statusCode, 200);
    assert.equal(r.headers['Cache-Control'], 'no-store');
    const cles = [];
    const parcourir = v => { if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { cles.push(k); parcourir(x); } };
    parcourir(JSON.parse(r.body));
    assert.ok(cles.length > 10);
    assert.deepEqual(cles.filter(k => /mail|name_client|phone|customer|holder|order/i.test(k)), []);
    assert.ok(!r.body.includes('a@b.c') && !r.body.includes('Ana'));
});

test('no token → 401, wrong token → 401', async () => {
    const deps = { env: { SITE_AGENT_TOKEN: BON }, lire: lecture() };
    assert.equal((await traiter(requete(null), deps)).statusCode, 401);
    assert.equal((await traiter(requete(BON + 'z'), deps)).statusCode, 401);
});

test('missing or short SITE_AGENT_TOKEN → 503, never open', async () => {
    assert.equal((await traiter(requete(''), { env: {}, lire: lecture() })).statusCode, 503);
    assert.equal((await traiter(requete('court'), { env: { SITE_AGENT_TOKEN: 'court' }, lire: lecture() })).statusCode, 503);
});

test('only GET is accepted: the agent cannot write', async () => {
    for (const m of ['POST', 'PUT', 'DELETE']) assert.equal((await traiter(requete(BON, m), { env: { SITE_AGENT_TOKEN: BON }, lire: lecture() })).statusCode, 405);
});

test('a database failure → 500 without detail', async () => {
    const r = await traiter(requete(BON), { env: { SITE_AGENT_TOKEN: BON }, lire: async () => { throw new Error('secret db detail'); } });
    assert.equal(r.statusCode, 500);
    assert.ok(!r.body.includes('secret'));
});

test('sold_last_7d counts only tickets bought in the 7 days before now', () => {
    const commandes = [...COMMANDES, { id: 3, purchased_at: '2026-12-13T10:00:00Z' }, { id: 4, purchased_at: '2026-12-14T10:00:00Z' }];
    const billets = [...BILLETS,
        { order_id: 3, ticket_id: 'portimao_welcome_2027', ticket_tier_id: 'tier_1', ticket_tier_amount: 2500, status: 'valid' },
        { order_id: 4, ticket_id: 'portimao_welcome_2027', ticket_tier_id: 'tier_1', ticket_tier_amount: 2500, status: 'valid' }];
    const r = resumerPourAgent({ definitions: DEFS, commandes, billets, maintenant: MAINTENANT });
    const t1 = r.events.find(e => e.slug === 'portimao_welcome_2027').releases[0];
    assert.equal(t1.sold, 4);
    assert.equal(t1.sold_last_7d, 3, 'le 13/12 est hors fenêtre (20/12 − 7 jours), le 14/12 dedans');
});

test('an unsubscribed buyer is not counted in the agent segments', () => {
    const { cle } = require('../netlify/functions/lib/desinscription.js');
    const com = [{ id: 1, customer_email: 'Ana@Mail.com ', purchased_at: '2026-06-10T10:00:00Z' }, { id: 2, customer_email: 'bob@mail.com', purchased_at: '2026-06-10T10:00:00Z' }];
    const bil = [{ order_id: 1, ticket_id: 'portimao_welcome_2027', status: 'valid' }, { order_id: 2, ticket_id: 'portimao_welcome_2027', status: 'valid' }];
    const base = { definitions: DEFS, commandes: com, billets: bil, maintenant: MAINTENANT };
    assert.equal(resumerPourAgent(base).segments['acheteurs:portimao_welcome_2027'], 2);
    assert.equal(resumerPourAgent({ ...base, desinscrits: new Set([cle('ana@mail.com')]) }).segments['acheteurs:portimao_welcome_2027'], 1);
});
