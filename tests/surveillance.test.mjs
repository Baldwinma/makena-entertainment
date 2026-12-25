// Surveillance : page cassée, paiement sans commande, billet jamais envoyé, caisse en erreur → un e-mail au propriétaire, sans répétition.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
const { surveiller } = require('../netlify/functions/surveillance.js');
const incidents = require('../netlify/functions/lib/incidents.js');
const emails = require('../netlify/functions/lib/emails-site.js');

const T0 = new Date('2027-02-10T12:00:00Z'), plus = (d, min) => new Date(+d + min * 6e4), iso = (d, min) => plus(d, min).toISOString();
const env = { SITE_URL: 'https://makenaevents.com', RESEND_API_KEY: 'x', TICKET_FROM_EMAIL: 'Makena <t@x.co>', STRIPE_SECRET_KEY: 'sk' };
const cs = (id, o = {}) => ({ id, created: +plus(T0, -90) / 1000, payment_status: 'paid', status: 'complete', return_url: 'https://makenaevents.com/checkout-success?session_id=x', metadata: { cart: 'true' }, amount_total: 5000, currency: 'eur', ...o });
function deps(o = {}) {
  const envois = [];
  return { envois, d: { env, maintenant: T0, charger: async () => true, pause: async () => {}, chemins: async () => ['/', '/portimao'], lirePage: async () => ({ status: 200, html: '<!doctype html><html><head></head><body><main>ok</main></body></html>' }),
    sessions: async () => o.liste || [], envoyer: async m => { envois.push(m); }, ...o } };
}
const base = (t = {}, o = {}) => fausseBase({ app_settings: [], event_orders: [], trip_bookings: [], ...t }, { reel: true, ...o });
beforeEach(() => emails.appliquerEmails(null));

test('tout va bien : aucun e-mail, le passage est noté', async () => {
  const b = base({ event_orders: [{ id: 1, stripe_session_id: 'cs_1', purchased_at: iso(T0, -60), ticket_email_sent_at: iso(T0, -59) }] }), { envois, d } = deps({ liste: [cs('cs_1')] });
  await surveiller(b, d);
  assert.equal(envois.length, 0);
  const e = await incidents.etat(b);
  assert.deepEqual([e.verifie, e.problemes], [T0.toISOString(), []]);
});

test('page cassée : deux lectures ratées, un seul e-mail ; réparée : un e-mail, puis plus rien', async () => {
  const b = base(); let casse = true;
  const { envois, d } = deps({ lirePage: async u => (casse && u.endsWith('/portimao') ? { status: 500, html: '' } : { status: 200, html: '<html><main></main></html>' }) });
  await surveiller(b, d); await surveiller(b, { ...d, maintenant: plus(T0, 15) });
  assert.equal(envois.length, 1);
  assert.match(envois[0].subject, /page/i); assert.match(envois[0].html, /\/portimao/); assert.match(envois[0].html, /500/);
  assert.equal(envois[0].to, emails.DEFAUTS_EMAILS.messages.destinataire, 'sans adresse réglée : celle des messages');
  assert.equal((await incidents.etat(b)).problemes[0].type, 'page');
  casse = false;
  await surveiller(b, { ...d, maintenant: plus(T0, 30) }); await surveiller(b, { ...d, maintenant: plus(T0, 45) });
  assert.equal(envois.length, 2); assert.match(envois[1].subject, /réglé/i);
  assert.deepEqual((await incidents.etat(b)).problemes, []);
});

test('un seul raté passager : rien', async () => {
  let n = 0; const { envois, d } = deps({ lirePage: async () => (n++ ? { status: 200, html: '<html><main></main></html>' } : { status: 502, html: '' }) });
  await surveiller(base(), d); assert.equal(envois.length, 0);
});

test('payé chez Stripe mais pas de commande : alerte ; trop récent, autre site, enregistrement de carte : ignorés', async () => {
  const b = base({ trip_bookings: [{ id: 'b1', payment_status: 'paid' }, { id: 'b2', payment_status: 'paid', balance_stripe_payment_intent_id: 'pi_1,pi_2' }, { id: 'b3', payment_status: 'pending' }] });
  const { envois, d } = deps({ liste: [cs('cs_perdu'), cs('cs_neuf', { created: +plus(T0, -10) / 1000 }), cs('cs_ailleurs', { return_url: 'https://autre.com/ok' }), cs('cs_carte', { mode: 'setup', payment_status: 'no_payment_required' }),
    cs('cs_sejour', { metadata: { booking_type: 'trip', booking_id: 'b1' } }), cs('cs_solde', { metadata: { booking_type: 'trip_balance', booking_id: 'b2' }, payment_intent: 'pi_2' }), cs('cs_sejour_perdu', { metadata: { booking_type: 'trip', booking_id: 'b3' } }), cs('cs_impaye', { payment_status: 'unpaid' })] });
  await surveiller(b, d);
  assert.equal(envois.length, 1);
  assert.match(envois[0].html, /cs_perdu/); assert.match(envois[0].html, /cs_sejour_perdu/);
  assert.doesNotMatch(envois[0].html, /cs_neuf|cs_ailleurs|cs_carte|cs_solde|cs_impaye|cs_sejour</);
});

test('billet pas envoyé 30 min après l’achat : alerte sans nom ni e-mail du client', async () => {
  const o = (id, min, x = {}) => ({ id, stripe_session_id: id, customer_name: 'Zoe Secret', customer_email: 'zoe@secret.co', purchased_at: iso(T0, min), ticket_email_sent_at: null, ...x });
  const { envois, d } = deps();
  await surveiller(base({ event_orders: [o('cs_a', -40), o('cs_b', -5), o('cs_c', -60, { ticket_email_sent_at: iso(T0, -59) }), o('cs_d', -60 * 80)] }), d);
  assert.equal(envois.length, 1);
  assert.match(envois[0].html, /1 commande/); assert.doesNotMatch(JSON.stringify(envois), /secret/i);
});

test('caisse en erreur : notée par la fonction de paiement, puis alerte groupée ; un refus normal n’est pas une panne', async () => {
  const b = base(); utiliserBase(b); Object.assign(process.env, { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k' });
  const suivre = code => incidents.suivre('caisse', async () => ({ statusCode: code, body: '{"error":"Unable to start checkout."}' }))({});
  const vrai = console.error; console.error = () => {};
  assert.equal((await suivre(409)).statusCode, 409); assert.equal(b.tables.app_settings.length, 0);
  await suivre(500); await suivre(500);
  await assert.rejects(incidents.suivre('caisse', async () => { throw new Error('boum'); })({}), /boum/);
  console.error = vrai;
  const { envois, d } = deps({ maintenant: new Date() });
  await surveiller(b, d); await surveiller(b, d);
  assert.equal(envois.length, 1); assert.match(envois[0].html, /3 fois/);
});

test('coupée dans l’admin : rien ne part, l’état reste visible ; adresse réglable', async () => {
  const casse = { lirePage: async () => ({ status: 500, html: '' }) };
  emails.appliquerEmails({ surveillance: { actif: false } });
  const b = base(), x = deps(casse); await surveiller(b, x.d); assert.equal(x.envois.length, 0); assert.equal((await incidents.etat(b)).problemes.length, 1);
  emails.appliquerEmails({ notifications: [{ email: 'moi@x.co', problemes: true }, { email: 'autre@x.co', ventes: true }] });
  const y = deps(casse); await surveiller(b, y.d); assert.equal(y.envois[0].to, 'moi@x.co', 'rallumée : le problème en cours est dit');
});

test('base ou Stripe en panne : les autres contrôles continuent, la panne est dite une seule fois par jour', async () => {
  const x = deps({ sessions: async () => { throw new Error('stripe down'); } }); const vrai = console.error; console.error = () => {};
  const b = base(); await surveiller(b, x.d); assert.equal(x.envois.length, 0, 'un raté de Stripe ne suffit pas'); await surveiller(b, x.d); assert.equal(x.envois.length, 1); assert.match(x.envois[0].html, /Stripe/);
  const panne = { message: 'down' }, y = deps({ charger: async () => false });
  const mort = base({}, { erreurs: { 'app_settings:select': panne, 'app_settings:upsert': panne, 'event_orders:select': panne } });
  await surveiller(mort, y.d); await surveiller(mort, y.d); console.error = vrai;
  assert.equal(new Set(y.envois.map(m => m.cle)).size, 1, 'même clé : Resend n’en envoie qu’un');
  assert.match(y.envois[0].html, /base/i);
});

test('e-mail non parti : l’alerte repart au passage suivant', async () => {
  const b = base(), casse = { lirePage: async () => ({ status: 500, html: '' }) }, vrai = console.error; console.error = () => {};
  await surveiller(b, deps({ ...casse, envoyer: async () => { throw new Error('resend'); } }).d); console.error = vrai;
  const { envois, d } = deps(casse); await surveiller(b, d); assert.equal(envois.length, 1);
});

test('réglages : interrupteur et adresse dans l’admin, passage toutes les 15 minutes, paiements suivis', async () => {
  const { REGLAGES } = await import('../netlify/functions/lib/site/reglages.mjs');
  const g = REGLAGES.emails.schema.find(c => c.cle === 'surveillance');
  assert.deepEqual(g.champs.map(c => c.cle), ['actif']);
  const lire = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(lire('netlify.toml'), /\[functions\."surveillance"\]\s+schedule = "[\d,]+ \* \* \* \*"/);
  for (const f of ['create-checkout-session', 'trip-booking-checkout', 'groupe-payer']) assert.match(lire(`netlify/functions/${f}.js`), /suivre\('caisse'/, f);
});
