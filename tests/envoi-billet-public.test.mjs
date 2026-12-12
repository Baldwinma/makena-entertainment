// Renvoi public d'un billet par e-mail : seulement à l'adresse de l'acheteur, et sans divulguer l'erreur du fournisseur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });

const require = createRequire(import.meta.url);
const BILLET = { ticket_code: 'MK-AB12', event_name: 'Welcome Party', status: 'valid', holder_name: 'Ada', holder_email: 'ada@example.com' };

async function envoyer(billet, email, resend = () => new Response('{"id":"e1"}')) {
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', RESEND_API_KEY: 're', TICKET_FROM_EMAIL: 'tickets@makenaevents.com', SITE_URL: 'https://makenaevents.com' });
  utiliserBase(fausseBase({ event_tickets: [billet], event_content_overrides: [] }));
  const appels = []; const vrai = globalThis.fetch; const err = console.error; console.error = () => {};
  globalThis.fetch = async (u, o) => { appels.push(String(u)); return resend(u, o); };
  try {
    const r = await require('../netlify/functions/send-ticket-email.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ email, ticketCode: billet.ticket_code }) });
    return { r, envois: appels.filter(u => u.includes('resend')).length, corps: JSON.parse(r.body) };
  } finally { globalThis.fetch = vrai; console.error = err; }
}

test('billet sans adresse d’acheteur : refusé (sinon n’importe qui l’envoie à n’importe quelle adresse)', async () => {
  const { r, envois } = await envoyer({ ...BILLET, holder_email: null }, 'pirate@example.com');
  assert.equal(r.statusCode, 403);
  assert.equal(envois, 0);
});

test('envoi à l’acheteur : accepté', async () => {
  const { r, envois } = await envoyer(BILLET, 'ADA@example.com');
  assert.equal(r.statusCode, 200);
  assert.equal(envois, 1);
});

test('échec du fournisseur d’e-mail : message générique, rien de son erreur interne', async () => {
  const { r, corps } = await envoyer(BILLET, 'ada@example.com', () => new Response('{"message":"API key re_secret invalid"}', { status: 401 }));
  assert.equal(r.statusCode, 500);
  assert.doesNotMatch(corps.error, /re_secret|API key|401/i);
});

test('page publique d’un billet : l’adresse e-mail de l’acheteur n’est jamais renvoyée', async () => {
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
  utiliserBase(fausseBase({ event_tickets: [BILLET], event_content_overrides: [] }));
  const r = await require('../netlify/functions/public-ticket.js').handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { ticket: BILLET.ticket_code } });
  assert.equal(r.statusCode, 200);
  assert.doesNotMatch(r.body, /ada@example\.com/);
  assert.match(r.body, /Welcome Party/);
});
