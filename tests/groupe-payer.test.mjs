// Paiement groupé : chaque ami paie sa part par son lien (session Stripe d'un billet, au prix figé du groupe),
// la part passe à « payée » quand Stripe confirme ; part payée ou délai passé = refus clair.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const sessions = [], expirees = [], existantes = new Map();
fauxModule('stripe', function Stripe() {
  return { checkout: { sessions: {
    create: async s => { sessions.push(s); const id = 'cs_grp_' + sessions.length; existantes.set(id, { id, status: 'open', payment_status: 'unpaid' }); return { id, url: 'https://checkout.stripe.com/c/' + id }; },
    retrieve: async id => existantes.get(id) || { id, status: 'expired' },
    expire: async id => { expirees.push(id); return { id }; },
  } } };
});
const require = createRequire(import.meta.url);
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
const groupes = require('../netlify/functions/lib/groupes.js');
const payer = require('../netlify/functions/groupe-payer.js').handler;
const etat = require('../netlify/functions/groupe-etat.js').handler;
const { marquerPartGroupe } = require('../netlify/functions/lib/process-checkout-session.js');

const MAINTENANT = Date.parse('2026-06-01T12:00:00Z');
const G = { id: 'a1b2c3d4e5f6', ticketId: 'dc_welcome_party', tierId: 'tier_1', tierName: 'Tier 1', montant: 2000, devise: 'usd', nomSoiree: 'Welcome Party', packageEvents: [],
  cree: '2026-06-01T10:00:00.000Z', expire: '2026-06-03T10:00:00.000Z', rappel: false, clos: false,
  parts: [{ nom: 'Léa', email: 'lea@x.co', t: 'tokLea0000000000' }, { nom: 'Sam', email: 'sam@x.co', t: 'tokSam0000000000' }] };
const resa = (k, status = 'pending', expires_at = G.expire) => ({ id: 'r' + k, stripe_session_id: `grp_${G.id}_${k}`, ticket_id: G.ticketId, tier_id: 'tier_1', quantity: 1, status, expires_at });

function base(resas = [resa(0), resa(1)], extra = []) {
  const b = fausseBase({ app_settings: [{ key: groupes.PREFIXE + G.id, value: JSON.stringify(G) }, ...extra], event_ticket_reservations: resas, event_tickets: [], ticket_config_overrides: [] }, { reel: true });
  utiliserBase(b);
  return b;
}
async function appel(fn, ev) {
  mock.timers.enable({ apis: ['Date'], now: MAINTENANT });
  const err = console.error; console.error = () => {};
  try { return await fn({ headers: { 'x-nf-client-connection-ip': '10.8.0.' + Math.floor(Math.random() * 250) }, ...ev }); }
  finally { console.error = err; mock.timers.reset(); }
}
const post = corps => appel(payer, { httpMethod: 'POST', body: JSON.stringify(corps) });

test('Sam paie sa part : session Stripe d’1 billet au prix figé + frais, e-mail prérempli, réservation du groupe liée', async () => {
  sessions.length = 0;
  const b = base();
  const r = await post({ g: G.id, t: 'tokSam0000000000' });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(JSON.parse(r.body).url, 'https://checkout.stripe.com/c/cs_grp_1');
  const s = sessions[0];
  assert.equal(s.line_items[0].price_data.unit_amount, 2000, 'prix du groupe, pas celui du jour');
  assert.equal(s.line_items[0].quantity, 1);
  assert.equal(s.line_items[0].price_data.product_data.metadata.ticket_id, 'dc_welcome_party');
  assert.match(s.line_items[1].price_data.product_data.name, /processing fee/i);
  assert.equal(s.customer_email, 'sam@x.co');
  assert.equal(s.metadata.groupe_resa, `grp_${G.id}_1`);
  assert.equal(s.metadata.quantity, '1');
  assert.equal(s.success_url, 'https://makenaevents.com/checkout-success?session_id={CHECKOUT_SESSION_ID}');
  assert.equal(s.cancel_url, `https://makenaevents.com/groupe?g=${G.id}&t=tokSam0000000000`);
  assert.equal(b.tables.event_ticket_reservations[1].expires_at, G.expire, 'délai inchangé quand il reste du temps');
});

test('Sam recommence : l’ancienne session encore ouverte est fermée (jamais deux paiements pour une place)', async () => {
  sessions.length = 0; expirees.length = 0;
  base();
  await post({ g: G.id, t: 'tokSam0000000000' });
  await post({ g: G.id, t: 'tokSam0000000000' });
  assert.deepEqual(expirees, ['cs_grp_1']);
});

test('ancienne session déjà payée : 409, pas de nouvelle session', async () => {
  sessions.length = 0;
  base(undefined, [{ key: `site:groupe-session:${G.id}_1`, value: 'cs_paye' }]);
  existantes.set('cs_paye', { id: 'cs_paye', status: 'complete', payment_status: 'paid' });
  const r = await post({ g: G.id, t: 'tokSam0000000000' });
  assert.equal(r.statusCode, 409, r.body);
  assert.equal(sessions.length, 0);
});

test('paiement juste avant le délai : la place reste bloquée jusqu’à la fin de la session Stripe', async () => {
  sessions.length = 0;
  const proche = '2026-06-01T12:10:00.000Z';
  const b = base([resa(0), resa(1, 'pending', proche)]);
  const g2 = { ...G, expire: proche };
  b.tables.app_settings[0].value = JSON.stringify(g2);
  const r = await post({ g: G.id, t: 'tokSam0000000000' });
  assert.equal(r.statusCode, 200, r.body);
  const fin = sessions[0].expires_at * 1000;
  assert.equal(new Date(b.tables.event_ticket_reservations[1].expires_at).getTime(), fin);
});

test('refus : part déjà payée (409), délai passé (410), mauvais lien (404)', async () => {
  base([resa(0), resa(1, 'paid')]);
  assert.equal((await post({ g: G.id, t: 'tokSam0000000000' })).statusCode, 409);
  base([resa(0), resa(1, 'pending', '2026-06-01T11:00:00.000Z')]);
  assert.equal((await post({ g: G.id, t: 'tokSam0000000000' })).statusCode, 410);
  base();
  assert.equal((await post({ g: G.id, t: 'mauvais000000000' })).statusCode, 404);
  assert.equal((await post({ g: 'zz', t: 'tokSam0000000000' })).statusCode, 404);
});

test('Stripe confirme le paiement de Sam : sa place du groupe passe à « paid » (rejeu sans effet)', async () => {
  const b = base();
  const session = { id: 'cs_grp_9', metadata: { groupe_resa: `grp_${G.id}_1` } };
  await marquerPartGroupe(b, session);
  await marquerPartGroupe(b, session);
  assert.equal(b.tables.event_ticket_reservations[1].status, 'paid');
  assert.equal(b.tables.event_ticket_reservations[0].status, 'pending');
  await marquerPartGroupe(b, { id: 'cs_x', metadata: { groupe_resa: "grp_' or 1=1" } });
  assert.equal(b.tables.event_ticket_reservations[0].status, 'pending', 'valeur mal formée ignorée');
});

test('page du groupe : l’ami voit les statuts, l’organisateur voit aussi les liens pour payer à la place', async () => {
  base([resa(0, 'paid'), resa(1)]);
  const ami = await appel(etat, { httpMethod: 'GET', queryStringParameters: { g: G.id, t: 'tokSam0000000000' } });
  assert.equal(ami.statusCode, 200);
  const v = JSON.parse(ami.body);
  assert.deepEqual(v.parts.map(p => p.statut), ['paye', 'attente']);
  assert.ok(!ami.body.includes('@') && !ami.body.includes('tokLea'));
  const orga = JSON.parse((await appel(etat, { httpMethod: 'GET', queryStringParameters: { g: G.id, t: 'tokLea0000000000' } })).body);
  assert.equal(orga.organisateur, true);
  assert.equal(orga.parts[1].t, 'tokSam0000000000');
  assert.equal((await appel(etat, { httpMethod: 'GET', queryStringParameters: { g: G.id, t: 'nonnonnonnonnonn' } })).statusCode, 404);
});

/* Double clic, ou l'organisateur qui paie pour Sam pendant que Sam paie : une seule page de paiement à la fois par part. */
const VERROU = `site:groupe-verrou:${G.id}_1`;
function baseVerrou(depuisMs) {
  const b = fausseBase({ app_settings: [{ key: groupes.PREFIXE + G.id, value: JSON.stringify(G) }, { key: VERROU, value: new Date(MAINTENANT - depuisMs).toISOString() }],
    event_ticket_reservations: [resa(0), resa(1)], event_tickets: [], ticket_config_overrides: [] },
  { reel: true, erreurs: { 'app_settings:insert': { code: '23505', message: 'duplicate key value violates unique constraint' } } });
  utiliserBase(b);
  return b;
}

test('paiement de la même part déjà en cours d’ouverture : 409, aucune deuxième session Stripe', async () => {
  sessions.length = 0;
  baseVerrou(10e3);
  const r = await post({ g: G.id, t: 'tokSam0000000000' });
  assert.equal(r.statusCode, 409, r.body);
  assert.equal(sessions.length, 0);
});

test('verrou oublié depuis plus d’une minute : ignoré, le paiement s’ouvre', async () => {
  sessions.length = 0;
  baseVerrou(120e3);
  const r = await post({ g: G.id, t: 'tokSam0000000000' });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(sessions.length, 1);
});

test('après l’ouverture du paiement, le verrou de la part est retiré', async () => {
  sessions.length = 0;
  const b = base();
  const r = await post({ g: G.id, t: 'tokSam0000000000' });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(b.tables.app_settings.filter(l => l.key.startsWith('site:groupe-verrou:')).length, 0);
});

test('pixel Meta accepté par l’ami qui paie : noté sur sa session (achat envoyé à Meta par le serveur), jamais sans accord', async () => {
  sessions.length = 0;
  base();
  const r = await post({ g: G.id, t: 'tokSam0000000000', meta: { accord: true, fbp: 'fb.1.1700000000000.77', page: 'https://makenaevents.com/groupe?g=x' } });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(sessions[0].metadata.mk_meta, '1');
  assert.equal(sessions[0].metadata.mk_fbp, 'fb.1.1700000000000.77');
  assert.equal(sessions[0].metadata.groupe_resa, `grp_${G.id}_1`);
  sessions.length = 0; existantes.clear();
  base();
  await post({ g: G.id, t: 'tokSam0000000000' });
  assert.equal(sessions[0].metadata.mk_meta, undefined);
});
