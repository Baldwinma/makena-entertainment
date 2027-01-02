// Segments chiffrés et envoi des e-mails des agents IA de Makena Business (réservé au propriétaire).
import './horloge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { calculerSegments, segmentConnu } = require('../netlify/functions/lib/agent-segments.js');
const { traiterEnvoi, verifierHtml } = require('../netlify/functions/lib/agent-envoi.js');
const { cle: cleDesinscrit } = require('../netlify/functions/lib/desinscription.js');
const { resumerPourAgent } = require('../netlify/functions/lib/agent-lecture.js');

const COMMANDES = [
    { id: 1, customer_email: 'Ana@Mail.com ', purchased_at: '2026-06-10T10:00:00Z' },
    { id: 2, customer_email: 'bob@mail.com', purchased_at: '2027-01-05T10:00:00Z' },
    { id: 3, customer_email: 'ana@mail.com', purchased_at: '2026-06-11T10:00:00Z' },
    { id: 4, customer_email: 'pas-une-adresse', purchased_at: '2026-06-11T10:00:00Z' },
];
const BILLETS = [
    { order_id: 1, ticket_id: 'pt27_welcome', status: 'valid' },
    { order_id: 2, ticket_id: 'pt27_white', status: 'valid' },
    { order_id: 2, ticket_id: 'pt27_welcome', status: 'refunded' },
    { order_id: 3, ticket_id: 'pt27_white', status: 'valid' },
    { order_id: 4, ticket_id: 'pt27_white', status: 'valid' },
];
const LISTES = [
    { liste: 'notif:pt27_white', email: 'c@mail.com' }, { liste: 'notif:pt27_welcome', email: 'C@mail.com' },
    { liste: 'attente:pt27_white', email: 'd@mail.com' }, { liste: 'membres', email: 'e@mail.com' },
];
const SLUGS = ['pt27_welcome', 'pt27_white'];
const DONNEES = { commandes: COMMANDES, billets: BILLETS, listes: LISTES, slugs: SLUGS };

test('segments are counts of distinct valid addresses, from valid tickets only', () => {
    const s = calculerSegments(DONNEES);
    assert.equal(s['acheteurs:pt27_welcome'], 1);          /* ana ; bob remboursé */
    assert.equal(s['acheteurs:pt27_white'], 2);            /* bob, ana ; adresse invalide ignorée */
    assert.equal(s['acheteurs_sauf:pt27_welcome'], 1);     /* bob */
    assert.equal(s['acheteurs_sauf:pt27_white'], 0);
    assert.equal(s['anciens'], 1);                         /* ana : achats en 2026 seulement */
    assert.equal(s['liste:notif'], 1);
    assert.equal(s['liste:attente'], 1);
    assert.equal(s['liste:membres'], 1);
    for (const v of Object.values(s)) assert.equal(typeof v, 'number');
    assert.ok(!JSON.stringify(s).includes('@'));
});

test('known segments: fixed keys and per-event keys of existing events only', () => {
    assert.ok(segmentConnu('liste:membres', SLUGS));
    assert.ok(segmentConnu('acheteurs_sauf:pt27_white', SLUGS));
    assert.ok(!segmentConnu('acheteurs:inconnu', SLUGS));
    assert.ok(!segmentConnu('tout_le_monde', SLUGS));
});

test('agent-lecture adds segments and release detail, still without any address', () => {
    const defs = [{ id: 'pt27_white', name: 'All White', date: '2027-06-10', currency: 'eur',
        tiers: [{ id: 't1', name: 'Early', amount: 2000, capacity: 2, lowInventoryThreshold: 1 }, { id: 't2', name: 'R2', amount: 3000, capacity: null }] }];
    const r = resumerPourAgent({ definitions: defs, commandes: COMMANDES, billets: BILLETS.map(b => ({ ...b, ticket_tier_id: 't1' })), listes: LISTES, maintenant: Date.parse('2027-01-06T12:00:00Z') });
    const e = r.events.find(x => x.slug === 'pt27_white');
    assert.deepEqual(e.releases[0], { id: 't1', name: 'Early', price: 2000, quantity: 2, sold: 3, remaining: 0, active: false, seuil: 1, sold_last_7d: 1 });
    assert.equal(e.releases[1].remaining, null);
    assert.equal(e.releases[1].active, true);
    assert.equal(r.segments['acheteurs:pt27_white'], 2);
    assert.ok(!JSON.stringify(r).includes('@'));
});

const JETON = 'w'.repeat(32);
const ENV = { SITE_AGENT_WRITE_TOKEN: JETON, AGENT_TEST_EMAILS: 'pat@makena.test' };
const PID = '3f1c2d4e-0000-4000-8000-000000000001';
const corps = (o = {}) => JSON.stringify({ proposal_id: PID, segment: 'acheteurs_sauf:pt27_welcome', subject: 'Your summer starts in Portimão',
    html: '<p>Hi!</p><a href="https://makenaevents.com/portimao?utm_source=email">Tickets</a>', ...o });
const req = (body, jeton = JETON, methode = 'POST') => ({ httpMethod: methode, headers: { 'X-Agent-Token': jeton }, body });
function deps(over = {}) {
    const envoyes = [], memoire = new Map();
    return {
        envoyes, memoire,
        env: ENV,
        lire: async () => DONNEES,
        envoyer: async m => { envoyes.push(m); },
        etat: { lire: async id => memoire.get(id) || null, ecrire: async (id, v) => { memoire.set(id, v); } },
        ...over,
    };
}

test('sends only to the test addresses, whatever the segment size, and reports the segment size', async () => {
    const d = deps();
    const r = await traiterEnvoi(req(corps({ segment: 'acheteurs:pt27_white' })), d);
    assert.equal(r.statusCode, 200);
    assert.deepEqual(JSON.parse(r.body), { sent: 1, already: false, recipients: 2 });
    assert.equal(d.envoyes.length, 1);
    assert.equal(d.envoyes[0].to, 'pat@makena.test');
    assert.match(d.envoyes[0].subject, /^\[Agents · acheteurs:pt27_white · 2 personnes\] Your summer/);
    assert.match(d.envoyes[0].cle, /^agent:3f1c2d4e-0000-4000-8000-000000000001:[0-9a-f]{16}$/);
    assert.ok(!d.envoyes.some(m => /mail\.com/.test(m.to)));
});

test('same proposal twice → already, nothing sent again', async () => {
    const d = deps();
    await traiterEnvoi(req(corps()), d);
    const r = await traiterEnvoi(req(corps()), d);
    assert.deepEqual(JSON.parse(r.body), { sent: 0, already: true, recipients: 1 });
    assert.equal(d.envoyes.length, 1);
});

test('empty test list → 424 (configuration, not retried), nothing sent', async () => {
    const d = deps({ env: { SITE_AGENT_WRITE_TOKEN: JETON, AGENT_TEST_EMAILS: ' , pas-une-adresse' } });
    const r = await traiterEnvoi(req(corps()), d);
    assert.equal(r.statusCode, 424);
    assert.equal(JSON.parse(r.body).error, 'test_emails_absent');
    assert.equal(d.envoyes.length, 0);
});

test('bad input is refused: unknown segment, script, foreign link, long subject, bad id', async () => {
    const cas = [
        [{ segment: 'tout_le_monde' }, 'segment'],
        [{ html: '<p>x</p><script>alert(1)</script>' }, 'html'],
        [{ html: '<a href="https://evil.example/x">x</a>' }, 'html'],
        [{ html: '<img src=x onerror="alert(1)">' }, 'html'],
        [{ html: '<a href="javascript:alert(1)">x</a>' }, 'html'],
        [{ subject: 'x'.repeat(121) }, 'subject'],
        [{ subject: '' }, 'subject'],
        [{ proposal_id: '../etc' }, 'proposal_id'],
    ];
    for (const [o, err] of cas) {
        const d = deps();
        const r = await traiterEnvoi(req(corps(o)), d);
        assert.equal(r.statusCode, 400, JSON.stringify(o));
        assert.equal(JSON.parse(r.body).error, err);
        assert.equal(d.envoyes.length, 0);
    }
    assert.equal((await traiterEnvoi(req('{oops'), deps())).statusCode, 400);
});

test('links to makenaevents.com and MAKENA networks are allowed', () => {
    assert.equal(verifierHtml('<a href="https://www.makenaevents.com/x">a</a><a href="https://www.instagram.com/makena_entertainment">b</a><img src="https://makenaevents.com/i.jpg">'), true);
    assert.equal(verifierHtml('<a href="http://makenaevents.com/x">a</a>'), false);
});

test('token: wrong → 401, missing config → 424, GET → 405', async () => {
    assert.equal((await traiterEnvoi(req(corps(), 'mauvais-jeton-de-32-caracteres-xx'), deps())).statusCode, 401);
    assert.equal((await traiterEnvoi(req(corps(), JETON), deps({ env: { AGENT_TEST_EMAILS: 'pat@makena.test' } }))).statusCode, 424);
    assert.equal((await traiterEnvoi(req(corps(), JETON, 'GET'), deps())).statusCode, 405);
});

test('a Resend failure is reported (502) and nothing is marked as sent', async () => {
    const d = deps({ envoyer: async () => { throw new Error('Resend API error 500'); } });
    const r = await traiterEnvoi(req(corps()), d);
    assert.equal(r.statusCode, 502);
    assert.equal(d.memoire.size, 0);
});

test('segments exclude unsubscribed addresses (case-insensitive) everywhere', () => {
    const desinscrits = new Set([cleDesinscrit('ana@mail.com'), cleDesinscrit('c@mail.com')]);
    const s = calculerSegments({ ...DONNEES, desinscrits });
    assert.equal(s['acheteurs:pt27_welcome'], 0);          /* ana, écrite en majuscules dans la commande */
    assert.equal(s['acheteurs:pt27_white'], 1);            /* bob seul */
    assert.equal(s['acheteurs_sauf:pt27_welcome'], 1);
    assert.equal(s['anciens'], 0);
    assert.equal(s['liste:notif'], 0);                     /* c@mail.com, écrite en majuscules */
    assert.equal(s['liste:attente'], 1);
});

test('traiterEnvoi: recipients excludes unsubscribed, footer mentions the unsubscribe link without adding it, still test addresses only', async () => {
    const d = deps({ lire: async () => ({ ...DONNEES, desinscrits: new Set([cleDesinscrit('ana@mail.com')]) }) });
    const r = await traiterEnvoi(req(corps({ segment: 'acheteurs:pt27_white' })), d);
    assert.deepEqual(JSON.parse(r.body), { sent: 1, already: false, recipients: 1 });
    assert.equal(d.envoyes[0].to, 'pat@makena.test');
    assert.match(d.envoyes[0].html, /Les vrais envois porteront un lien de désinscription/);
    assert.ok(!/href\s*=\s*["']?[^"'\s>]*\/\.netlify\/functions\/desinscription/i.test(d.envoyes[0].html));
    assert.ok(!/desinscription\?|[?&]j=/i.test(d.envoyes[0].html));
    assert.ok(!('headers' in d.envoyes[0]) && !/List-Unsubscribe/i.test(JSON.stringify(d.envoyes[0])));
});
