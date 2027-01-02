// Adresse du site dans les liens de paiement et les e-mails : jamais tirée de l'en-tête Host quand Netlify la donne.
import './horloge.mjs';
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

/* Aperçu Netlify (migrate) : URL vaut l'adresse principale (makenaevents.com, encore l'ancien site) ;
   les liens des e-mails (paiement groupé…) doivent rester sur l'aperçu, sinon 404. */
test('aperçu : les liens pointent vers l\'adresse de l\'aperçu, pas vers le site principal', () => {
  const env = { URL: 'https://makenaevents.com', CONTEXT: 'deploy-preview', DEPLOY_PRIME_URL: 'https://deploy-preview-2--makenaentertainments.netlify.app' };
  assert.equal(getBaseUrl({ headers: { host: 'evil.test' } }, env), 'https://deploy-preview-2--makenaentertainments.netlify.app');
});

test('production : l\'adresse principale reste, même si DEPLOY_PRIME_URL existe', () => {
  const env = { URL: 'https://makenaevents.com', CONTEXT: 'production', DEPLOY_PRIME_URL: 'https://main--makenaentertainments.netlify.app' };
  assert.equal(getBaseUrl({}, env), 'https://makenaevents.com');
});

test('aperçu reconnu à son hôte quand Netlify ne donne pas CONTEXT ; tout autre hôte est refusé', () => {
  const { noterApercu } = require('../netlify/functions/lib/url-site.js'), env = { URL: 'https://makenaevents.com', SITE_NAME: 'makenaentertainments' };
  const note = host => { noterApercu({ headers: { host } }, env); return getBaseUrl(null, env); };
  assert.equal(note('deploy-preview-2--makenaentertainments.netlify.app'), 'https://deploy-preview-2--makenaentertainments.netlify.app');
  for (const h of ['makenaevents.com', 'pirate.example', 'deploy-preview-2--pirate.netlify.app', 'deploy-preview-2--makenaentertainments.netlify.app.evil.test']) assert.equal(note(h), 'https://makenaevents.com', h);
  assert.equal(getBaseUrl(null, { ...env, SITE_URL: 'https://autre.test' }), 'https://autre.test');
});
