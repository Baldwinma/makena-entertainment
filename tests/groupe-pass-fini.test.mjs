// Groupe pour un pass : mêmes refus qu'un achat normal quand une des soirées est finie ou complète ; le délai s'arrête avec la première.
import { test, mock, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', SUPABASE_URL: 'https://b.test', SUPABASE_SERVICE_ROLE_KEY: 'c', SITE_URL: 'https://x.test', RESEND_API_KEY: 'r', TICKET_FROM_EMAIL: 'f@x.test', ADMIN_SESSION_SECRET: 's', MK_SOIREES_OUVERTES: '1' });
let paiement;
fauxModule('stripe', function () { return { checkout: { sessions: { create: async p => { paiement = p; return { id: 'cs_1', url: 'u' }; }, retrieve: async () => null } } }; });
globalThis.fetch = async u => new Response(String(u).includes('resend') ? '{}' : '[]');
const F = f => require('../netlify/functions/' + f), G = F('lib/groupes.js');
const { getTicketDefinition } = F('lib/ticket-catalog.js');
let ip = 0;
const poster = async (f, x) => { const r = await F(f).handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '10.0.1.' + ++ip }, body: JSON.stringify(x) }); return { code: r.statusCode, ...JSON.parse(r.body) }; };
const jour = d => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: Date.parse(d) }); };
const PE = ['pt27_welcome_party', 'pt27_brunch_day_party_june_6', 'pt27_brunch_day_party_june_6'];
const creer = async (ticketId, packageEvents) => {
  const b = fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], event_orders: [], app_settings: [] }, { reel: true }); utiliserBase(b);
  const r = await poster('groupe-creer.js', { ticketId, packageEvents, organisateur: { nom: 'Ana', email: 'ana@ex.com' }, amis: [{ nom: 'Bob', email: 'bob@ex.com' }] });
  assert.equal(r.code, 200, r.error); return { b, g: await G.lire(b, r.groupe) };
};
after(() => mock.timers.reset());

for (const [pass, choix] of [['pt27_pass_3', PE], ['pt27_pass_all', []]]) test(`${pass} : délai au plus tard à la fin de la première soirée ; finie → ni paiement ni rappel, comme un achat normal`, async () => {
  jour('2027-06-05T12:00:00Z');
  const { b, g } = await creer(pass, choix);
  assert.ok(g.expire < '2027-06-06T12:00:00Z', g.expire);
  assert.equal(G.delaiProlonge(g, getTicketDefinition(pass).date), null);
  /* groupe d'avant ce correctif : délai encore ouvert */
  const tard = '2027-06-07T12:00:00.000Z'; await G.ecrire(b, { ...g, expire: tard }); for (const l of b.tables.event_ticket_reservations) l.expires_at = tard;
  jour('2027-06-07T06:00:00Z');
  const partis = [];
  await F('groupes-echeances.js').traiterGroupes(b, { envoyer: async m => { partis.push(m); }, maintenant: new Date() });
  assert.equal(partis.length, 0);
  assert.equal((await poster('groupe-payer.js', { g: g.id, t: g.parts[1].t })).code, 410);
});

test('soirée seule : la dernière place tenue par le groupe se paie toujours ; l’organisateur qui renonce chez Stripe revient avec son lien', async () => {
  jour('2027-03-01T12:00:00Z');
  const { b, g } = await creer('pt27_welcome_party', []);
  const ts = getTicketDefinition('pt27_welcome_party').tiers; let reste = ts.reduce((s, t) => s + t.capacity, 0) - 2;
  for (const t of ts) for (let i = 0; i < t.capacity && reste > 0; i++, reste--) b.tables.event_tickets.push({ ticket_code: t.id + i, ticket_id: 'pt27_welcome_party', ticket_tier_id: t.id, event_name: 'Welcome Party', status: 'valid' });
  const retour = async corps => { const r = await poster('groupe-payer.js', { g: g.id, t: g.parts[1].t, ...corps }); assert.equal(r.code, 200, r.error); return new URL(paiement.cancel_url).searchParams.get('t'); };
  assert.equal(await retour({ retour: g.parts[0].t }), g.parts[0].t);
  assert.equal(await retour({ retour: 'x'.repeat(22) }), g.parts[1].t);
  assert.equal(await retour({}), g.parts[1].t);
});
