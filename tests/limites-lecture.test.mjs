// Lectures publiques ou protégées par un code : une même adresse ne peut pas essayer des codes en rafale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const ip = a => ({ 'x-nf-client-connection-ip': a });

test('billet public : 60 lectures par adresse et par 10 minutes, puis 429 ; une autre adresse passe', async () => {
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  utiliserBase(fausseBase({ event_tickets: [] }));
  const { handler } = require('../netlify/functions/public-ticket.js');
  const lire = (a, code) => handler({ httpMethod: 'GET', headers: ip(a), queryStringParameters: { ticket: code } });
  const codes = [];
  for (let i = 0; i < 61; i++) codes.push((await lire('9.9.9.1', 'MK-' + i)).statusCode);
  assert.ok(codes.slice(0, 60).every(c => c !== 429), codes.join(','));
  assert.equal(codes[60], 429);
  assert.notEqual((await lire('9.9.9.2', 'MK-1')).statusCode, 429);
});

test('commandes Afriskii : 20 codes partenaire faux par adresse, puis 429 même avec le bon code', async () => {
  process.env.AFRISKII_PARTNER_TOKEN = 'bon-code';
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  utiliserBase(fausseBase({ event_orders: [], event_tickets: [] }));
  const { handler } = require('../netlify/functions/admin-afriskii-orders.js');
  const essai = (a, jeton) => handler({ httpMethod: 'GET', headers: { ...ip(a), 'x-partner-token': jeton } });
  for (let i = 0; i < 20; i++) assert.equal((await essai('8.8.8.1', 'faux' + i)).statusCode, 401);
  assert.equal((await essai('8.8.8.1', 'faux')).statusCode, 429);
  assert.equal((await essai('8.8.8.1', 'bon-code')).statusCode, 429, 'adresse bloquée pendant la fenêtre');
  assert.notEqual((await essai('8.8.8.2', 'bon-code')).statusCode, 429);
  delete process.env.AFRISKII_PARTNER_TOKEN;
});
