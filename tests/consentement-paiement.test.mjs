// Case « pas d'actus » au paiement : métadonnée Stripe mk_news, désinscription à la confirmation, date de consentement.
import './horloge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../netlify/functions/lib/desinscription.js');

const session = (meta, email = 'Pat@Mail.com ') => ({ id: 'cs_1', metadata: meta, customer_details: { email } });

function deps(over = {}) {
    const ecrits = [];
    return { ecrits, ecrire: async (k, v) => { ecrits.push([k, v]); }, lire: async () => null, ...over };
}
const silence = fn => async () => {
    const orig = console.error, vus = [];
    console.error = (...a) => vus.push(a.join(' '));
    try { await fn(vus); } finally { console.error = orig; }
};

test('versMetaNews : sansActus === true donne mk_news "0"', () => {
    assert.deepEqual(D.versMetaNews({ sansActus: true }), { mk_news: '0' });
});

test('versMetaNews : booléen strict, tout le reste est ignoré', () => {
    for (const v of ['oui', 'true', 1, 'on', null, undefined, false, {}, []]) assert.deepEqual(D.versMetaNews({ sansActus: v }), {}, String(v));
    assert.deepEqual(D.versMetaNews(null), {});
    assert.deepEqual(D.versMetaNews(undefined), {});
});

test('mk_news "0" : la clé de désinscription est écrite (source paiement), sans adresse en clair', async () => {
    const d = deps();
    await D.apresPaiement(session({ mk_news: '0' }), d);
    const [[k, v]] = d.ecrits.filter(([k]) => k.startsWith(D.PREFIXE));
    assert.equal(k, D.cle('pat@mail.com'));
    assert.equal(v.source, 'paiement');
    assert.ok(!JSON.stringify(d.ecrits).includes('mail.com'));
});

test('sans mk_news : aucune désinscription écrite', async () => {
    for (const meta of [{}, undefined, { mk_news: '1' }, { mk_news: 0 }]) {
        const d = deps();
        await D.apresPaiement(session(meta), d);
        assert.equal(d.ecrits.filter(([k]) => k.startsWith(D.PREFIXE)).length, 0, JSON.stringify(meta));
    }
});

test('désinscrire qui lève : ne lève pas, erreur journalisée sans adresse', silence(async vus => {
    const d = deps({ ecrire: async k => { if (k.startsWith(D.PREFIXE)) throw new Error('base en panne'); } });
    await assert.doesNotReject(D.apresPaiement(session({ mk_news: '0' }), d));
    assert.ok(vus.length >= 1);
    assert.ok(!vus.join(' ').toLowerCase().includes('mail.com'));
}));

test('mk_news "0" sans adresse : rien d\'écrit, pas d\'erreur', async () => {
    const d = deps();
    await D.apresPaiement({ id: 'cs_2', metadata: { mk_news: '0' }, customer_details: null }, d);
    assert.equal(d.ecrits.filter(([k]) => k.startsWith(D.PREFIXE)).length, 0);
});

test('site:consentement:depuis écrit une fois, avec la date du jour, s\'il est absent', async () => {
    const d = deps();
    await D.apresPaiement(session({}), d);
    assert.deepEqual(d.ecrits, [[D.CLE_CONSENTEMENT, new Date().toISOString().slice(0, 10)]]);
    assert.equal(D.CLE_CONSENTEMENT, 'site:consentement:depuis');
});

test('site:consentement:depuis déjà présent : jamais réécrit', async () => {
    const d = deps({ lire: async () => '2026-12-01' });
    await D.apresPaiement(session({ mk_news: '0' }), d);
    assert.equal(d.ecrits.filter(([k]) => k === D.CLE_CONSENTEMENT).length, 0);
});

test('lecture de la date en échec : rien d\'écrit, erreur journalisée, commande non bloquée', silence(async vus => {
    const d = deps({ lire: async () => { throw new Error('lecture impossible'); } });
    await assert.doesNotReject(D.apresPaiement(session({ mk_news: '0' }), d));
    assert.equal(d.ecrits.filter(([k]) => k === D.CLE_CONSENTEMENT).length, 0);
    assert.equal(d.ecrits.filter(([k]) => k.startsWith(D.PREFIXE)).length, 1, 'la désinscription part quand même');
    assert.ok(vus.length >= 1);
}));

test('écriture de la date en échec : ne lève pas', silence(async () => {
    const d = deps({ ecrire: async k => { if (k === D.CLE_CONSENTEMENT) throw new Error('x'); } });
    await assert.doesNotReject(D.apresPaiement(session({}), d));
}));
