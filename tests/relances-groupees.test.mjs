// Relances des réservations de séjour en attente : envoyées par lots (API batch de Resend), sans pause d'une adresse à l'autre ;
// seules les réservations dont l'e-mail est parti sont marquées relancées.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
process.env.PAUSE_LOTS_MS = '0';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const emails = require('../netlify/functions/lib/emails-site.js');
const trips = require('../netlify/functions/lib/trips.js');

const resa = (id, email) => ({ id, booking_ref: 'AS-' + id, trip_id: 'AS2027', room_type: 'shared', guest_count: 1, deposit_per_person: 20000, primary_email: email, primary_first_name: 'Ada', payment_status: 'pending', created_at: '2020-01-01T00:00:00Z', reminder_sent_at: null });

test('relances : un seul appel groupé pour toutes les réservations ; l’adresse refusée n’est pas marquée relancée', async () => {
  const appels = [];
  const vrai = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    if (String(u).includes('api.resend.com')) {
      appels.push({ url: String(u), corps: JSON.parse(o.body) });
      return new Response(JSON.stringify({ data: [{ id: 'a' }, { id: 'b' }], errors: [{ index: 1, message: 'invalid' }] }));
    }
    return new Response('[]');
  };
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  process.env.RESEND_API_KEY = 're'; process.env.TICKET_FROM_EMAIL = 'tickets@makenaevents.com';
  const b = fausseBase({ trip_bookings: [resa('b1', 'a@x.com'), resa('b2', 'bad@x.com'), resa('b3', 'c@x.com')] });
  utiliserBase(b);
  let r;
  try {
    const { handler } = require('../netlify/functions/admin-send-reminder.js');
    r = await handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: '{}' });
  } finally {
    globalThis.fetch = vrai; emails.oublierEmails(); trips.oublierSejours();
    for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'TICKET_FROM_EMAIL']) delete process.env[k];
  }
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(appels.map(a => a.url), ['https://api.resend.com/emails/batch'], 'un seul appel, groupé');
  assert.equal(appels[0].corps.length, 3);
  assert.ok(appels[0].corps.every(m => m.from === 'tickets@makenaevents.com' && m.subject && /<html/i.test(m.html)));
  const corps = JSON.parse(r.body);
  assert.equal(corps.sent, 2); assert.equal(corps.total, 3);
  assert.deepEqual(corps.failed.map(f => f.id), ['b2']);
  const t = Object.fromEntries(b.tables.trip_bookings.map(x => [x.id, x.reminder_sent_at]));
  assert.ok(t.b1 && t.b3, 'envoyées : marquées relancées');
  assert.equal(t.b2, null, 'refusée : pas marquée');
});

test('relance d’une fiche : une personne désinscrite ne reçoit rien et l’Admin le dit ; la liste va au-delà de 1000', async () => {
  const appels = [], vrai = globalThis.fetch;
  const { cle: cleDesinscrit } = require('../netlify/functions/lib/desinscription.js');
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  process.env.RESEND_API_KEY = 're'; process.env.TICKET_FROM_EMAIL = 'tickets@makenaevents.com';
  globalThis.fetch = async (u, o) => {
    if (String(u).includes('api.resend.com')) { appels.push(JSON.parse(o.body)); return new Response(JSON.stringify({ data: [{ id: 'a' }] })); }
    return new Response(String(u).includes('desinscrit') ? JSON.stringify([{ key: cleDesinscrit('stop@x.com'), value: '{}' }]) : '[]');
  };
  const b = fausseBase({ trip_bookings: [...Array.from({ length: 1100 }, (_, i) => resa('z' + i, `z${i}@x.com`)), resa('b1', 'a@x.com'), resa('b2', 'Stop@x.com')] }, { plafond: 1000 });
  utiliserBase(b);
  const headers = { authorization: 'Bearer ' + createAdminToken('lea') };
  let r, liste;
  try {
    const { handler } = require('../netlify/functions/admin-send-reminder.js');
    r = await handler({ httpMethod: 'POST', headers, body: JSON.stringify({ bookingIds: ['b1', 'b2'] }) });
    liste = await handler({ httpMethod: 'GET', headers });
  } finally {
    globalThis.fetch = vrai; emails.oublierEmails(); trips.oublierSejours();
    for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'TICKET_FROM_EMAIL']) delete process.env[k];
  }
  const corps = JSON.parse(r.body);
  assert.equal(corps.sent, 1, r.body);
  assert.deepEqual(corps.failed.map(f => f.id), ['b2']);
  assert.match(corps.failed[0].error, /unsubscribed/i);
  assert.deepEqual(appels.flat().map(m => [].concat(m.to)[0]), ['a@x.com']);
  assert.equal(JSON.parse(liste.body).bookings.length, 1102);
});
