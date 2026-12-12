// Adresse du site dans les liens de paiement et les e-mails : jamais tirée de l'en-tête Host quand Netlify la donne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { getBaseUrl } = require('../netlify/functions/lib/url-site.js');
const req = { headers: { host: 'pirate.example', 'x-forwarded-proto': 'http' } };

test('SITE_URL d’abord, sinon URL fournie par Netlify ; l’en-tête Host est ignoré', () => {
  assert.equal(getBaseUrl(req, { SITE_URL: 'https://makenaevents.com/', URL: 'https://autre.netlify.app' }), 'https://makenaevents.com');
  assert.equal(getBaseUrl(req, { URL: 'https://makenaevents.com' }), 'https://makenaevents.com');
});

test('sans aucune variable (local) : l’hôte de la requête, comme avant', () => {
  assert.equal(getBaseUrl({ headers: { host: 'localhost:8888' } }, {}), 'https://localhost:8888');
  assert.equal(getBaseUrl({ headers: {} }, {}), '');
});

test('toutes les fonctions qui construisent des liens utilisent ce module', () => {
  for (const f of ['create-checkout-session', 'ticket-qr', 'get-checkout-session', 'trip-booking-checkout', 'public-ticket', 'send-ticket-email', 'admin-trip-balance-request']) {
    const s = readFileSync(new URL(`../netlify/functions/${f}.js`, import.meta.url), 'utf8');
    assert.doesNotMatch(s, /function getBaseUrl/, f);
    assert.match(s, /require\('\.\/lib\/url-site'\)/, f);
  }
});
