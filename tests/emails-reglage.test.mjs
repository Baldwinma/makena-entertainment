// E-mails modifiables dans l'admin (app_settings « site:emails ») : sujets et textes lus à l'envoi,
// {mot} remplacés, texte de l'admin toujours échappé ; sans réglage, les textes d'avant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
process.env.UNSUBSCRIBE_SECRET = 'secret-de-test-desinscription-0001'; // sans lien de désinscription, aucun envoi groupé (424)
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const emails = require('../netlify/functions/lib/emails-site.js');
const trips = require('../netlify/functions/lib/trips.js');

/** fetch simulé : app_settings renvoie `reglages[cle]`, Resend est noté dans `envois`. */
function reseau(reglages = {}) {
  const envois = [];
  const vrai = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const url = String(u);
    if (url.includes('api.resend.com')) { envois.push(...[].concat(JSON.parse(o.body))); return new Response('{"id":"e1"}', { status: 200 }); }
    const cle = Object.keys(reglages).find(k => url.includes(encodeURIComponent(k)));
    return new Response(JSON.stringify(cle ? [{ value: JSON.stringify(reglages[cle]) }] : []), { status: 200 });
  };
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  process.env.RESEND_API_KEY = 're'; process.env.TICKET_FROM_EMAIL = 'tickets@makenaevents.com';
  return { envois, fin: () => { globalThis.fetch = vrai; emails.oublierEmails(); trips.oublierSejours(); for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'TICKET_FROM_EMAIL']) delete process.env[k]; } };
}

test('modèle de texte : {mot} remplacé, **gras**, HTML de l’admin et des valeurs échappé', () => {
  assert.equal(emails.html('Hi {name} <b>\n**{trip}**', { name: '<x>', trip: 'A&B' }), 'Hi &lt;x&gt; &lt;b&gt;<br><strong style="color:#fff">A&amp;B</strong>');
  assert.equal(emails.texte('**{trip}** · {ref} {inconnu}', { trip: 'A&B', ref: 'R1' }), 'A&B · R1 {inconnu}');
});

test('billet : sujet et intro du réglage ; sans réglage, le texte d’avant', async () => {
  const { sendTicketEmail } = require('../netlify/functions/send-ticket-email.js');
  const ticket = { ticket_code: 'ABC', event_name: 'Sunset <Party>', holder_name: 'Ada' };
  let n = reseau();
  try { await sendTicketEmail({ event: { headers: {} }, ticket, to: 'a@b.c' }); } finally { n.fin(); }
  assert.equal(n.envois[0].subject, 'You\'re in! Your ticket for Sunset <Party>');
  n = reseau({ 'site:emails': { billet: { sujet: '🎟 {event} — see you there', intro: 'Merci **{name}** !' }, contact: 'help@makenaevents.com' } });
  try { await sendTicketEmail({ event: { headers: {} }, ticket, to: 'a@b.c' }); } finally { n.fin(); }
  assert.equal(n.envois[0].subject, '🎟 Sunset <Party> — see you there');
  assert.match(n.envois[0].html, /Merci <strong[^>]*>Ada<\/strong> !/);
  assert.match(n.envois[0].html, /help@makenaevents\.com/);
  assert.match(n.envois[0].html, /Sunset &lt;Party&gt;/);
});

test('acompte de séjour : sujet du réglage avec {trip} et {ref}', async () => {
  const { sendTripConfirmationEmail } = require('../netlify/functions/lib/trip-emails.js');
  const n = reseau({ 'site:emails': { acompte: { sujet: 'Booked: {trip} ({ref})' } } });
  utiliserBase(fausseBase({
    trip_bookings: [{ id: 'b1', booking_ref: 'AS2027-XY', trip_id: 'AS2027', room_type: 'shared', guest_count: 1, deposit_per_person: 20000, deposit_total: 20000, primary_email: 'ada@example.com', primary_first_name: 'Ada', needs_roommate: false }],
    trip_booking_guests: [{ booking_id: 'b1', guest_number: 1, first_name: 'Ada', email: 'ada@example.com' }],
  }));
  try { await sendTripConfirmationEmail(require('../netlify/functions/lib/supabase.js').getSupabase(), 'b1'); } finally { n.fin(); }
  assert.equal(n.envois[0].subject, 'Booked: Stay & Slay 2027 · Afriskii x Makena (AS2027-XY)');
  assert.match(n.envois[0].html, /Stay &amp; Slay 2027/);
});

test('annonce « We’re live » : sujet, titre et programme du réglage, prénom remplacé', async () => {
  const n = reseau({ 'site:emails': { annonce: { sujet: '{name}, Lisbon is live', titre: 'Lisbon 2027', programme: [{ jour: 'MON', titre: 'Rooftop', texte: 'Sunset' }] } } });
  utiliserBase(fausseBase({ trip_interests: [{ first_name: 'Ada', last_name: null, email: 'ada@example.com' }] }));
  try {
    const { handler } = require('../netlify/functions/admin-trip-blast.js');
    const r = await handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: '{}' });
    assert.equal(r.statusCode, 200, r.body);
  } finally { n.fin(); }
  assert.equal(n.envois[0].subject, 'Ada, Lisbon is live');
  assert.match(n.envois[0].html, /Lisbon 2027/);
  assert.match(n.envois[0].html, /Rooftop/);
  assert.doesNotMatch(n.envois[0].html, /Boat Party \+ Group Dinner/);
});

test('candidature d’ambassadeur : envoyée au destinataire du réglage', async () => {
  const n = reseau({ 'site:emails': { candidature: { destinataire: 'team@makenaevents.com' } } });
  utiliserBase(fausseBase({ ambassadors: [] }));
  try {
    const { handler } = require('../netlify/functions/ambassador-apply.js');
    const r = await handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', phone: '+12025550100', city: 'DC', why: 'I love the events and my community.', instagram: 'ada' }) });
    assert.ok(r.statusCode < 300, r.body);
  } finally { n.fin(); }
  assert.ok(n.envois.some(e => e.to === 'team@makenaevents.com'), JSON.stringify(n.envois.map(e => e.to)));
});

test('mots hérités ({constructor}, {toString}) jamais remplacés', () => {
  const mails = require('../netlify/functions/lib/emails-site.js');
  assert.equal(mails.texte('A {constructor} B'), 'A {constructor} B');
  assert.equal(mails.html('A {toString} B'), 'A {toString} B');
});
