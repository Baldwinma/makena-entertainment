// API Conversions de Meta : l'achat est envoyé par le serveur (même eventID que le pixel), seulement avec l'accord du visiteur.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const capi = require('../netlify/functions/lib/meta-capi.js');

const sha = v => createHash('sha256').update(v).digest('hex');
const SESSION = {
  id: 'cs_test_abc', amount_total: 7210, currency: 'eur', created: 1800000000,
  customer_details: { email: '  Fan@Example.com ' },
  metadata: { mk_meta: '1', mk_fbp: 'fb.1.1700000000000.123456789', mk_fbc: 'fb.1.1700000000000.AbC_d-1', mk_ip: '203.0.113.9', mk_ua: 'Mozilla/5.0 Test', mk_url: 'https://makenaevents.com/portimao' }
};
const COMMUN = { meta: { actif: true, pixel: '1231363645790523', code_test: '' } };
function faux(statut = 200) {
  const appels = [];
  const f = async (url, o) => { appels.push({ url, corps: JSON.parse(o.body), o }); return { ok: statut < 300, status: statut, text: async () => '{}' }; };
  return { f, appels };
}
const opts = (extra = {}) => ({ env: { META_CAPI_TOKEN: 'jeton-secret' }, lireCommun: async () => COMMUN, quantite: 2, ids: ['welcome-party', 'welcome-party'], ...extra });

test('versMeta : rien sans accord, métadonnées propres avec accord (cookies du pixel vérifiés)', () => {
  assert.deepEqual(capi.versMeta(undefined, {}), {});
  assert.deepEqual(capi.versMeta({ accord: false, fbp: 'fb.1.1.1' }, {}), {});
  const m = capi.versMeta({ accord: true, fbp: 'fb.1.1700000000000.123', fbc: 'pas<un>cookie', page: 'https://makenaevents.com/portimao#x' },
    { 'x-nf-client-connection-ip': '203.0.113.9', 'user-agent': 'U'.repeat(900) });
  assert.equal(m.mk_meta, '1');
  assert.equal(m.mk_fbp, 'fb.1.1700000000000.123');
  assert.equal(m.mk_fbc, undefined);
  assert.equal(m.mk_ip, '203.0.113.9');
  assert.equal(m.mk_ua.length, 400);
  assert.equal(m.mk_url, 'https://makenaevents.com/portimao');
  for (const v of Object.values(m)) assert.ok(String(v).length <= 500, 'limite Stripe : 500 caractères par valeur');
});

test('achat avec accord : Purchase envoyé au pixel, eventID = commande, e-mail haché, jeton jamais dans l’adresse', async () => {
  const { f, appels } = faux();
  const r = await capi.envoyerAchat(SESSION, { ...opts(), f });
  assert.equal(r.envoye, true);
  assert.equal(appels.length, 1);
  assert.equal(appels[0].url, 'https://graph.facebook.com/v21.0/1231363645790523/events');
  assert.ok(!appels[0].url.includes('jeton'));
  const c = appels[0].corps;
  assert.equal(c.access_token, 'jeton-secret');
  assert.equal(c.test_event_code, undefined);
  const ev = c.data[0];
  assert.equal(ev.event_name, 'Purchase');
  assert.equal(ev.event_id, 'cs_test_abc');
  assert.equal(ev.action_source, 'website');
  assert.equal(ev.event_source_url, 'https://makenaevents.com/portimao');
  assert.equal(typeof ev.event_time, 'number');
  assert.deepEqual(ev.user_data, { em: [sha('fan@example.com')], external_id: [sha('fan@example.com')], client_ip_address: '203.0.113.9', client_user_agent: 'Mozilla/5.0 Test', fbp: 'fb.1.1700000000000.123456789', fbc: 'fb.1.1700000000000.AbC_d-1' });
  assert.deepEqual(ev.custom_data, { value: 72.1, currency: 'EUR', num_items: 2, content_type: 'product', content_ids: ['welcome-party'] });
  assert.ok(appels[0].o.signal, 'délai maximal');
});

test('code de test saisi dans l’Admin : joint à l’envoi', async () => {
  const { f, appels } = faux();
  await capi.envoyerAchat(SESSION, { ...opts({ lireCommun: async () => ({ meta: { ...COMMUN.meta, code_test: 'TEST12345' } }) }), f });
  assert.equal(appels[0].corps.test_event_code, 'TEST12345');
});

test('rien n’est envoyé : sans accord, sans jeton, pixel coupé dans l’Admin, ou numéro douteux', async () => {
  const cas = [
    [{ ...SESSION, metadata: {} }, opts()],
    [SESSION, opts({ env: {} })],
    [SESSION, opts({ lireCommun: async () => ({ meta: { ...COMMUN.meta, actif: false } }) })],
    [SESSION, opts({ lireCommun: async () => ({ meta: { ...COMMUN.meta, pixel: '12/../x' } }) })],
  ];
  for (const [s, o] of cas) {
    const { f, appels } = faux();
    const r = await capi.envoyerAchat(s, { ...o, f });
    assert.equal(r.envoye, false);
    assert.equal(appels.length, 0);
  }
});

test('Commun illisible : numéro du pixel par défaut ; Meta en panne : jamais d’exception', async () => {
  const { f, appels } = faux(500);
  const r = await capi.envoyerAchat(SESSION, { ...opts({ lireCommun: async () => { throw new Error('base'); } }), f });
  assert.equal(appels[0].url, 'https://graph.facebook.com/v21.0/1231363645790523/events');
  assert.equal(r.envoye, false);
  const r2 = await capi.envoyerAchat(SESSION, { ...opts(), f: async () => { throw new Error('réseau'); } });
  assert.equal(r2.envoye, false);
});

test('iPhone : téléphone, prénom, nom, ville, code postal et pays hachés en plus de l’e-mail (meilleure reconnaissance)', async () => {
  const { f, appels } = faux();
  const s = { ...SESSION, customer_details: { email: 'fan@example.com', name: '  Ada  Lovelace-King ', phone: '+33 6 12-34-56-78', address: { country: 'FR', city: 'Paris ', postal_code: '75011' } } };
  await capi.envoyerAchat(s, { ...opts(), f });
  const u = appels[0].corps.data[0].user_data;
  assert.deepEqual(u.ph, [sha('33612345678')]);
  assert.deepEqual(u.fn, [sha('ada')]);
  assert.deepEqual(u.ln, [sha('lovelace-king')]);
  assert.deepEqual(u.ct, [sha('paris')]);
  assert.deepEqual(u.zp, [sha('75011')]);
  assert.deepEqual(u.country, [sha('fr')]);
  assert.deepEqual(u.external_id, [sha('fan@example.com')]);
});
