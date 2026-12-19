// Désinscription : jeton HMAC, clé hachée, lien et en-têtes RFC 8058, stockage injecté.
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
