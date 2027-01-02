// Désinscription : jeton HMAC, clé hachée, lien et en-têtes RFC 8058, stockage injecté.
import './horloge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../netlify/functions/lib/desinscription.js');

const S = 'x'.repeat(32);
const ENV = { UNSUBSCRIBE_SECRET: S };

test('normalise avant hachage', () => {
    assert.equal(D.jeton('a@b.co', S), D.jeton(' A@B.co ', S));
});
test('jetonValide refuse une autre adresse, un autre secret, un jeton vide', () => {
    const j = D.jeton('a@b.co', S);
    assert.equal(D.jetonValide(' A@b.co', j, S), true);
    assert.equal(D.jetonValide('c@b.co', j, S), false);
    assert.equal(D.jetonValide('a@b.co', j, 'y'.repeat(32)), false);
    assert.equal(D.jetonValide('a@b.co', '', S), false);
    assert.equal(D.jetonValide('a@b.co', undefined, S), false);
});
test('cle hachée sans adresse en clair', () => {
    const c = D.cle('a@b.co');
    assert.match(c, /^site:desinscrit:[0-9a-f]{32}$/);
    assert.ok(!c.includes('a@b'));
    assert.equal(c, D.cle(' A@B.CO '));
});
test('lien nul sans secret de 24 caractères', () => {
    assert.equal(D.lien('a@b.co', { UNSUBSCRIBE_SECRET: 'court' }), null);
    assert.equal(D.lien('a@b.co', {}), null);
});
test('lien : base, adresse encodée, jeton', () => {
    const l = D.lien('a+x@b.co', ENV);
    assert.ok(l.startsWith('https://makenaevents.com/.netlify/functions/desinscription?e='));
    assert.ok(l.includes(encodeURIComponent('a+x@b.co')));
    assert.ok(l.endsWith('&j=' + D.jeton('a+x@b.co', S)));
});
test('SITE_URL https surcharge la base, http ignoré', () => {
    assert.ok(D.lien('a@b.co', { ...ENV, SITE_URL: 'https://exemple.test' }).startsWith('https://exemple.test/.netlify'));
    assert.ok(D.lien('a@b.co', { ...ENV, SITE_URL: 'http://exemple.test' }).startsWith('https://makenaevents.com/'));
});
test('entetes RFC 8058', () => {
    const h = D.entetes('a@b.co', ENV);
    assert.equal(h['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.equal(h['List-Unsubscribe'], `<${D.lien('a@b.co', ENV)}>`);
    assert.equal(D.entetes('a@b.co', {}), null);
});
test('desinscrire puis estDesinscrit, sans adresse stockée', async () => {
    const m = new Map();
    const ecrire = async (k, v) => { m.set(k, v); };
    const lire = async k => m.has(k) ? m.get(k) : null;
    assert.equal(await D.estDesinscrit('a@b.co', { lire }), false);
    await D.desinscrire(' A@B.co', { ecrire }, 'lien');
    assert.equal(await D.estDesinscrit('a@b.co', { lire }), true);
    const [k, v] = [...m][0];
    assert.equal(k, D.cle('a@b.co'));
    assert.ok(!JSON.stringify([...m]).includes('a@b'));
    assert.equal(v.source, 'lien');
    assert.ok(!Number.isNaN(Date.parse(v.t)));
});
test('desinscrire refuse une source inconnue', async () => {
    await assert.rejects(D.desinscrire('a@b.co', { ecrire: async () => {} }, 'autre'));
});
test('ensembleDesinscrits renvoie les clés', async () => {
    const lireTout = async p => { assert.equal(p, 'site:desinscrit:'); return ['site:desinscrit:aa', { key: 'site:desinscrit:bb' }]; };
    const s = await D.ensembleDesinscrits({ lireTout });
    assert.deepEqual([...s].sort(), ['site:desinscrit:aa', 'site:desinscrit:bb']);
});

// --- défauts de production, avec fetch injecté ---
const PENV = { SUPABASE_URL: 'https://x.supabase.test', SUPABASE_SERVICE_ROLE_KEY: 'k'.repeat(20) };
const rep = (ok, corps, status = ok ? 200 : 500) => ({ ok, status, json: async () => corps });

test('lireToutProd lit toutes les pages (page pleine puis page courte)', async () => {
    const urls = [];
    const pleine = Array.from({ length: D.PAGE }, (_, i) => ({ key: 'site:desinscrit:' + String(i).padStart(4, '0') }));
    const f = async u => { urls.push(u); return rep(true, urls.length === 1 ? pleine : [{ key: 'site:desinscrit:zzzz' }]); };
    const cles = await D.lireToutProd('site:desinscrit:', { env: PENV, f });
    assert.equal(cles.length, D.PAGE + 1);
    assert.equal(urls.length, 2);
    assert.ok(urls[0].includes('order=key') && urls[0].includes('offset=0'));
    assert.ok(urls[1].includes(`offset=${D.PAGE}`));
});
test('lireToutProd lève si une page échoue ou sans configuration', async () => {
    let n = 0;
    const pleine = Array.from({ length: D.PAGE }, () => ({ key: 'a' }));
    const f = async () => rep(++n === 1, pleine);
    await assert.rejects(D.lireToutProd('p', { env: PENV, f }), /liste 500/);
    await assert.rejects(D.lireToutProd('p', { env: {}, f }), /non configurée/);
});
test('ecrireProd : URL, upsert, corps sans adresse ; lève si !ok ou sans configuration', async () => {
    let appel;
    const f = async (u, o) => { appel = { u, o }; return rep(true, []); };
    await D.ecrireProd('site:desinscrit:ab', { t: 'T', source: 'lien' }, { env: PENV, f });
    assert.equal(appel.u, 'https://x.supabase.test/rest/v1/app_settings?on_conflict=key');
    assert.equal(appel.o.method, 'POST');
    assert.match(appel.o.headers.Prefer, /merge-duplicates/);
    assert.deepEqual(JSON.parse(appel.o.body), { key: 'site:desinscrit:ab', value: JSON.stringify({ t: 'T', source: 'lien' }) });
    await assert.rejects(D.ecrireProd('c', {}, { env: PENV, f: async () => rep(false, null, 503) }), /écriture 503/);
    await assert.rejects(D.ecrireProd('c', {}, { env: {}, f }), /non configurée/);
});
test('lireProd : URL et valeur ; lève si la base répond !ok', async () => {
    let u;
    const f = async x => { u = x; return rep(true, [{ value: JSON.stringify({ t: 'T', source: 'lien' }) }]); };
    assert.deepEqual(await D.lireProd('site:desinscrit:lp1', { env: PENV, f }), { t: 'T', source: 'lien' });
    assert.equal(u, 'https://x.supabase.test/rest/v1/app_settings?select=value&key=eq.site%3Adesinscrit%3Alp1');
    const mute = console.error; console.error = () => {};
    try { await assert.rejects(D.lireProd('site:desinscrit:lp2', { env: PENV, f: async () => rep(false, null) }), /lecture impossible/); }
    finally { console.error = mute; }
});

// --- Fonction desinscription (handler pur) ---
const F = require('../netlify/functions/desinscription.js');

const faux = () => {
    const m = new Map();
    return { m, ecrire: async (k, v) => { m.set(k, v); } };
};
const req = (methode, email, jt, extra = {}) => ({
    httpMethod: methode,
    queryStringParameters: { e: email, j: jt },
    ...extra
});

test('GET n\'écrit rien', async () => {
    const s = faux();
    const e = req('GET', 'pat@mail.com', D.jeton('pat@mail.com', S));
    for (let i = 0; i < 2; i++) {
        const r = await F.traiterDesinscription(e, { env: ENV, ecrire: s.ecrire });
        assert.equal(r.statusCode, 200);
        assert.ok(r.body.includes('<form method="post"'));
    }
    assert.equal(s.m.size, 0);
});
test('POST désinscrit', async () => {
    const s = faux();
    const r = await F.traiterDesinscription(req('POST', 'Pat@Mail.com ', D.jeton('pat@mail.com', S)), { env: ENV, ecrire: s.ecrire });
    assert.equal(r.statusCode, 200);
    assert.ok(s.m.has(D.cle('pat@mail.com')));
    assert.equal(s.m.get(D.cle('pat@mail.com')).source, 'lien');
});
test('POST One-Click', async () => {
    const s = faux();
    const e = req('POST', 'pat@mail.com', D.jeton('pat@mail.com', S), { body: 'List-Unsubscribe=One-Click' });
    const r = await F.traiterDesinscription(e, { env: ENV, ecrire: s.ecrire });
    assert.equal(r.statusCode, 200);
    assert.ok(s.m.has(D.cle('pat@mail.com')));
});
test('POST formulaire en base64 sans query', async () => {
    const s = faux();
    const body = Buffer.from(`e=${encodeURIComponent('pat@mail.com')}&j=${D.jeton('pat@mail.com', S)}`).toString('base64');
    const r = await F.traiterDesinscription({ httpMethod: 'POST', body, isBase64Encoded: true }, { env: ENV, ecrire: s.ecrire });
    assert.equal(r.statusCode, 200);
    assert.ok(s.m.has(D.cle('pat@mail.com')));
});
test('jeton d\'une autre adresse refusé', async () => {
    const s = faux();
    for (const m of ['GET', 'POST']) {
        const r = await F.traiterDesinscription(req(m, 'pat@mail.com', D.jeton('autre@mail.com', S)), { env: ENV, ecrire: s.ecrire });
        assert.equal(r.statusCode, 400);
    }
    const r = await F.traiterDesinscription({ httpMethod: 'POST' }, { env: ENV, ecrire: s.ecrire });
    assert.equal(r.statusCode, 400);
    assert.equal(s.m.size, 0);
});
test('secret absent : 503', async () => {
    const s = faux();
    const r = await F.traiterDesinscription(req('POST', 'pat@mail.com', 'x'), { env: { UNSUBSCRIBE_SECRET: 'court' }, ecrire: s.ecrire });
    assert.equal(r.statusCode, 503);
    assert.equal(s.m.size, 0);
});
test('PUT : 405', async () => {
    const r = await F.traiterDesinscription(req('PUT', 'pat@mail.com', D.jeton('pat@mail.com', S)), { env: ENV, ecrire: faux().ecrire });
    assert.equal(r.statusCode, 405);
});
test('adresse masquée, en-têtes de sécurité', async () => {
    const r = await F.traiterDesinscription(req('GET', 'pat@mail.com', D.jeton('pat@mail.com', S)), { env: ENV, ecrire: faux().ecrire });
    assert.ok(r.body.includes('p***@mail.com'));
    assert.ok(!r.body.includes('pat@mail.com'));
    assert.equal(r.headers['Cache-Control'], 'no-store');
    assert.equal(r.headers['X-Robots-Tag'], 'noindex');
    assert.equal(r.headers['Content-Security-Policy'], "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    assert.equal(r.headers['Referrer-Policy'], 'no-referrer');
});
test('échec d\'écriture : 500, pas de succès affiché', async () => {
    const r = await F.traiterDesinscription(req('POST', 'pat@mail.com', D.jeton('pat@mail.com', S)), { env: ENV, ecrire: async () => { throw new Error('x'); } });
    assert.equal(r.statusCode, 500);
    assert.ok(!r.body.includes('anymore'));
});
