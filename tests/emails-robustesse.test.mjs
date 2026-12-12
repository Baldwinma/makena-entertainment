// E-mails de séjour : un e-mail qui ne part pas n'est jamais compté comme envoyé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const emails = require('../netlify/functions/lib/emails-site.js');
const trips = require('../netlify/functions/lib/trips.js');
const { sendTripConfirmationEmail } = require('../netlify/functions/lib/trip-emails.js');

/** fetch simulé : Resend refuse les adresses de `refus`. */
function reseau({ refus = [], resend = true } = {}) {
  const envois = [];
  const vrai = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    if (String(u).includes('api.resend.com')) { const b = JSON.parse(o.body); if (refus.includes(b.to)) return new Response('boom', { status: 500 }); envois.push(b); return new Response('{"id":"e1"}'); }
    return new Response('[]');
  };
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  if (resend) { process.env.RESEND_API_KEY = 're'; process.env.TICKET_FROM_EMAIL = 'tickets@makenaevents.com'; }
  return { envois, fin: () => { globalThis.fetch = vrai; emails.oublierEmails(); trips.oublierSejours(); for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'TICKET_FROM_EMAIL']) delete process.env[k]; } };
}
const RESA = { id: 'b1', booking_ref: 'AS2027-XY', trip_id: 'AS2027', room_type: 'shared', guest_count: 2, deposit_per_person: 20000, deposit_total: 40000, primary_email: 'ada@example.com', primary_first_name: 'Ada', needs_roommate: false, payment_status: 'pending', created_at: '2020-01-01T00:00:00Z', reminder_sent_at: null };
const base = () => fausseBase({ trip_bookings: [{ ...RESA }], trip_booking_guests: [{ booking_id: 'b1', guest_number: 1, first_name: 'Ada', email: 'ada@example.com' }, { booking_id: 'b1', guest_number: 2, first_name: 'Bo', email: 'bo@example.com' }] });
const supa = () => require('../netlify/functions/lib/supabase.js').getSupabase();

test('confirmation de séjour sans service d’e-mail configuré : erreur, pas un succès silencieux', async () => {
  const n = reseau({ resend: false }); utiliserBase(base());
  try { await assert.rejects(sendTripConfirmationEmail(supa(), 'b1'), /not configured/i); } finally { n.fin(); }
});

test('confirmation de séjour : un destinataire refusé n’empêche pas les autres ; l’échec est signalé', async () => {
  const n = reseau({ refus: ['ada@example.com'] }); utiliserBase(base());
  try { await assert.rejects(sendTripConfirmationEmail(supa(), 'b1'), /ada@example\.com/); } finally { n.fin(); }
  assert.deepEqual(n.envois.map(e => e.to), ['bo@example.com']);
});

test('confirmation de séjour : réservation introuvable → erreur', async () => {
  const n = reseau(); utiliserBase(base());
  try { await assert.rejects(sendTripConfirmationEmail(supa(), 'nope'), /not found/i); } finally { n.fin(); }
});

test('relance : sans service d’e-mail, la réservation est en échec et pas marquée relancée', async () => {
  const n = reseau({ resend: false }); const b = base(); utiliserBase(b);
  const { handler } = require('../netlify/functions/admin-send-reminder.js');
  let r;
  try { r = await handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: '{}' }); } finally { n.fin(); }
  const corps = JSON.parse(r.body);
  assert.equal(corps.sent, 0);
  assert.equal(corps.failed.length, 1);
  assert.equal(b.tables.trip_bookings[0].reminder_sent_at, null);
});

test('candidature d’ambassadeur : un refus de Resend pour la notification est journalisé, la candidature reste acceptée', async () => {
  const n = reseau({ refus: ['admin@makenaevents.com'] });
  utiliserBase(fausseBase({ ambassadors: [] }));
  const erreurs = []; const err = console.error; console.error = (...a) => erreurs.push(a.map(String).join(' '));
  let r;
  try {
    r = await require('../netlify/functions/ambassador-apply.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', phone: '+12025550100', city: 'DC', why: 'I love the events and my community.', instagram: 'ada' }) });
    await new Promise(ok => setTimeout(ok, 20));
  } finally { console.error = err; n.fin(); }
  assert.ok(r.statusCode < 300, r.body);
  assert.ok(erreurs.some(e => /notification/i.test(e) && /500/.test(e)), erreurs.join('\n'));
});
