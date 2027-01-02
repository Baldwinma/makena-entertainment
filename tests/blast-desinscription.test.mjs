// Blasts marketing (soirée et séjour) : les désinscrits sont exclus, en-têtes RFC 8058, lien dans le pied, échec fermé.
import './horloge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../netlify/functions/lib/desinscription.js');
const mails = require('../netlify/functions/lib/emails-site.js');
const evt = require('../netlify/functions/admin-event-blast.js');
const trip = require('../netlify/functions/admin-trip-blast.js');
const { envoyerParLots } = require('../netlify/functions/lib/envoi-lots.js');

const SECRET = 'u'.repeat(32);
const ENV = { RESEND_API_KEY: 'k', TICKET_FROM_EMAIL: 'from@makena.test', UNSUBSCRIBE_SECRET: SECRET };
const SOIREE = 'pt27_welcome_party';
const post = body => ({ httpMethod: 'POST', headers: {}, body: JSON.stringify(body) });

function requete(resultat) {
    const q = { select: () => q, eq: () => q, in: () => q, is: () => q, like: () => q, range: () => q, order: () => q, then: (ok, ko) => Promise.resolve(resultat).then(ok, ko) };
    return q;
}
const faux = tables => ({ from: t => requete(tables[t]) });

function deps(tables, over = {}) {
    const appels = [];
    return {
        appels,
        env: ENV,
        charger: async () => {},
        requireRole: async () => ({ role: 'gestion' }),
        getSupabase: () => faux(tables),
        envoyer: async (messages, opts) => { appels.push({ messages, opts }); return messages.map(m => ({ email: m.to, ok: true, error: null })); },
        lireDesinscrits: async () => new Set([D.cle('pat@mail.com')]),
        ...over,
    };
}

const BILLETS = { data: [
    { holder_name: 'Ana Lopes', holder_email: 'ana@mail.com', ticket_code: 'A1', status: 'valid', ticket_id: SOIREE },
    { holder_name: 'Pat Roy', holder_email: 'Pat@Mail.com ', ticket_code: 'P1', status: 'valid', ticket_id: SOIREE },
], error: null };
const TABLES_EVT = { event_tickets: BILLETS, eventbrite_imports: { data: [], error: null } };

test('blast soirée : un désinscrit (casse et espaces) est exclu, en-têtes et lien présents', async () => {
    const d = deps(TABLES_EVT);
    const r = await evt.traiter(post({ eventId: SOIREE, subject: 'Hi', body: 'Hello {name}' }), d);
    assert.equal(r.statusCode, 200);
    assert.deepEqual(JSON.parse(r.body), { sent: 1, failed: [], total: 1, excluded: 1 });
    const [m] = d.appels[0].messages;
    assert.equal(d.appels[0].messages.length, 1);
    assert.equal(m.to, 'ana@mail.com');
    assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.equal(m.headers['List-Unsubscribe'], D.entetes('ana@mail.com', ENV)['List-Unsubscribe']);
    assert.ok(m.html.includes('>Unsubscribe</a>'));
    assert.ok(m.html.includes(mails.echapper(D.lien('ana@mail.com', ENV))));
});

test('blast soirée sans secret : 424, aucun envoi, aucune lecture', async () => {
    let lu = 0;
    const d = deps(TABLES_EVT, { env: { ...ENV, UNSUBSCRIBE_SECRET: 'court' }, lireDesinscrits: async () => { lu++; return new Set(); } });
    const r = await evt.traiter(post({ eventId: SOIREE, subject: 'Hi', body: 'x' }), d);
    assert.equal(r.statusCode, 424);
    assert.equal(JSON.parse(r.body).error, 'unsubscribe_not_configured');
    assert.equal(d.appels.length, 0);
    assert.equal(lu, 0);
});

test('blast soirée : liste des désinscrits illisible → 500 unsubscribe_read, rien ne part', async () => {
    const d = deps(TABLES_EVT, { lireDesinscrits: async () => { throw new Error('base'); } });
    const r = await evt.traiter(post({ eventId: SOIREE, subject: 'Hi', body: 'x' }), d);
    assert.equal(r.statusCode, 500);
    assert.equal(JSON.parse(r.body).error, 'unsubscribe_read');
    assert.equal(d.appels.length, 0);
});

test('blast soirée : tous désinscrits → rien n\'est envoyé, excluded compté', async () => {
    const d = deps(TABLES_EVT, { lireDesinscrits: async () => new Set([D.cle('ana@mail.com'), D.cle('pat@mail.com')]) });
    const r = await evt.traiter(post({ eventId: SOIREE, subject: 'Hi', body: 'x' }), d);
    assert.deepEqual(JSON.parse(r.body), { sent: 0, failed: [], total: 0, excluded: 2 });
    assert.equal(d.appels.length, 0);
});

test('blast soirée : mode test avec lien et en-têtes, sans secret 424', async () => {
    const d = deps(TABLES_EVT);
    const r = await evt.traiter(post({ eventId: SOIREE, subject: 'Hi', body: 'x', test: 'moi@makena.test' }), d);
    assert.equal(r.statusCode, 200);
    assert.equal(JSON.parse(r.body).test, true);
    assert.ok(d.appels[0].messages[0].headers['List-Unsubscribe']);
    const d2 = deps(TABLES_EVT, { env: { ...ENV, UNSUBSCRIBE_SECRET: undefined } });
    assert.equal((await evt.traiter(post({ eventId: SOIREE, subject: 'Hi', body: 'x', test: 'moi@makena.test' }), d2)).statusCode, 424);
    assert.equal(d2.appels.length, 0);
});

test('blast soirée : l\'accès admin reste exigé', async () => {
    const d = deps(TABLES_EVT, { requireRole: async () => null });
    assert.equal((await evt.traiter(post({ eventId: SOIREE, subject: 'Hi', body: 'x' }), d)).statusCode, 401);
});

const CONTACTS = { data: [
    { first_name: 'Ana', last_name: 'L', email: 'ana@mail.com' },
    { first_name: 'Pat', last_name: 'R', email: ' PAT@mail.com' },
], error: null };

test('blast séjour : un désinscrit est exclu, en-têtes et lien dans le pied', async () => {
    mails.appliquerEmails({ annonce: { sujet: 'Custom subject' } });
    try {
        const d = deps({ trip_interests: CONTACTS, app_settings: { data: [], error: null } });
        const r = await trip.traiter(post({}), d);
        assert.equal(r.statusCode, 200);
        assert.deepEqual(JSON.parse(r.body), { sent: 1, failed: [], total: 1, excluded: 1 });
        const [m] = d.appels[0].messages;
        assert.equal(d.appels[0].messages.length, 1);
        assert.equal(m.to, 'ana@mail.com');
        assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
        assert.ok(m.html.includes('>Unsubscribe</a>'));
        assert.ok(m.html.includes(mails.echapper(D.lien('ana@mail.com', ENV))));
    } finally { mails.oublierEmails(); }
});

test('blast séjour : adresses ciblées désinscrites exclues aussi ; sans secret 424 ; lecture en échec 500', async () => {
    mails.appliquerEmails({ annonce: { sujet: 'Custom subject' } });
    try {
        const d = deps({ trip_interests: CONTACTS, app_settings: { data: [], error: null } });
        const r = await trip.traiter(post({ emails: ['PAT@mail.com', 'ana@mail.com'] }), d);
        assert.equal(JSON.parse(r.body).excluded, 1);
        assert.equal(d.appels[0].messages.length, 1);
        const d2 = deps({ trip_interests: CONTACTS, app_settings: { data: [], error: null } }, { env: { ...ENV, UNSUBSCRIBE_SECRET: '' } });
        assert.equal((await trip.traiter(post({}), d2)).statusCode, 424);
        assert.equal(d2.appels.length, 0);
        const d3 = deps({ trip_interests: CONTACTS, app_settings: { data: [], error: null } }, { lireDesinscrits: async () => { throw new Error('x'); } });
        const r3 = await trip.traiter(post({}), d3);
        assert.equal(r3.statusCode, 500);
        assert.equal(JSON.parse(r3.body).error, 'unsubscribe_read');
        assert.equal(d3.appels.length, 0);
    } finally { mails.oublierEmails(); }
});

test('envoyerParLots transmet headers seulement quand il est présent', async () => {
    const vu = [];
    const f = globalThis.fetch;
    globalThis.fetch = async (u, o) => { vu.push(JSON.parse(o.body)); return { ok: true, json: async () => ({}) }; };
    process.env.PAUSE_LOTS_MS = '0';
    try {
        await envoyerParLots([{ from: 'a', to: 'b@c.co', subject: 's', html: 'h', headers: { 'List-Unsubscribe': '<x>' } }, { from: 'a', to: 'd@c.co', subject: 's', html: 'h' }], { idempotence: false });
    } finally { globalThis.fetch = f; }
    assert.deepEqual(vu[0][0].headers, { 'List-Unsubscribe': '<x>' });
    assert.ok(!('headers' in vu[0][1]));
});
