// Paiement groupé et liste d'attente, cas tordus : adresse refusée, ami retiré puis remis, soirée fermée ou finie.
import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const sessions = [];
fauxModule('stripe', function Stripe() { return { checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_1', url: 'https://checkout.stripe.com/c/1' }; }, retrieve: async id => ({ id, status: 'expired' }), expire: async id => ({ id }) } } }; });
const require = createRequire(import.meta.url);
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com', RESEND_API_KEY: 're', TICKET_FROM_EMAIL: 'tickets@makenaevents.com' });
const groupes = require('../netlify/functions/lib/groupes.js');
const cat = require('../netlify/functions/lib/ticket-catalog.js');
const { traiterGroupes } = require('../netlify/functions/groupes-echeances.js');
const { traiterAttente } = require('../netlify/functions/attente-alerte.js');
const creer = require('../netlify/functions/groupe-creer.js').handler, ajouter = require('../netlify/functions/groupe-ajouter.js').handler, payer = require('../netlify/functions/groupe-payer.js').handler;

const BILLET = 'dc_welcome_party';
const G = { id: 'a1b2c3d4e5f6', ticketId: BILLET, tierId: 'tier_1', tierName: 'Tier 1', montant: 2000, devise: 'usd', nomSoiree: 'Welcome Party', packageEvents: [],
  cree: '2026-06-01T10:00:00.000Z', expire: '2026-06-03T10:00:00.000Z', rappel: false, clos: false,
  parts: [{ nom: 'Léa', email: 'lea@x.co', t: 'tokLea0000000000' }, { nom: 'Sam', email: 'sam@x.co', t: 'tokSam0000000000' }, { nom: 'Ines', email: 'ines@x.co', t: 'tokInes000000000' }] };
const base = (g = G, etats = ['pending', 'pending', 'pending']) => {
  const b = fausseBase({ app_settings: [{ key: groupes.PREFIXE + g.id, value: JSON.stringify(g) }], event_tickets: [], ticket_config_overrides: [],
    event_ticket_reservations: etats.map((status, k) => ({ id: 'r' + k, stripe_session_id: `grp_${g.id}_${k}`, ticket_id: BILLET, tier_id: 'tier_1', quantity: 1, status, expires_at: g.expire })) }, { reel: true });
  utiliserBase(b); return b;
};
const lireG = b => JSON.parse(b.tables.app_settings.find(l => l.key === groupes.PREFIXE + G.id).value);
const fermer = () => cat.setVentePages([{ groupe: true, archive: true, statut: 'archive', ouverture: '', billets: [{ id: BILLET, ouverture: '' }] }]);
let ip = 0;
async function a(date, fn) {
  const vrai = globalThis.fetch, err = console.error;
  globalThis.fetch = async u => new Response('{}', { status: String(u).includes('resend') ? 200 : 500 }); console.error = () => {};
  mock.timers.enable({ apis: ['Date'], now: Date.parse(date) });
  try { return await fn(); } finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}
const poste = (h, corps) => h({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': `10.77.0.${++ip}` }, body: JSON.stringify(corps) });
afterEach(() => cat.setVentePages(null));

test('une adresse refusée ne prive pas les amis suivants de leur rappel ; elle seule est réessayée', async () => {
  const b = base(), mails = []; let panne = true;
  const envoyer = async m => { if (panne && m.to === 'sam@x.co') throw new Error('Resend 422'); mails.push(m.to); };
  const r = await a('2026-06-02T10:30:00Z', () => traiterGroupes(b, { envoyer, maintenant: new Date('2026-06-02T10:30:00Z') }));
  assert.deepEqual(mails, ['lea@x.co', 'ines@x.co']);
  assert.equal(r.erreurs, 1);
  assert.equal(lireG(b).rappel, false);
  panne = false;
  await a('2026-06-02T11:30:00Z', () => traiterGroupes(b, { envoyer, maintenant: new Date('2026-06-02T11:30:00Z') }));
  assert.deepEqual(mails, ['lea@x.co', 'ines@x.co', 'sam@x.co'], 'Léa et Ines : pas de second rappel');
  assert.equal(lireG(b).rappel, true);
  const n = await groupes.prolonger(b, lireG(b), '2026-06-04T10:00:00.000Z', '2026-06-02T12:00:00.000Z');
  assert.ok(!n.rappel && !(n.rappeles || []).length, 'délai repoussé : tout le monde sera rappelé');
});

test('un ami ajouté pendant l’envoi des rappels n’est pas effacé du groupe', async () => {
  const b = base();
  await a('2026-06-02T10:30:00Z', () => traiterGroupes(b, { maintenant: new Date('2026-06-02T10:30:00Z'), envoyer: async m => {
    if (m.to === 'lea@x.co') await groupes.ecrire(b, { ...lireG(b), parts: [...G.parts, { nom: 'Bo', email: 'bo@x.co', t: 'tokBo00000000000' }] });
  } }));
  assert.equal(lireG(b).parts.length, 4);
  assert.equal(lireG(b).rappel, true);
});

test('bilan : l’ami retiré n’y figure pas et ne compte pas ; adresse toujours refusée 3 jours après : groupe clos', async () => {
  const b = base({ ...G, rappel: true, parts: G.parts.map((p, k) => (k === 2 ? { ...p, retire: true } : p)) }, ['paid', 'paid', 'pending']), mails = [];
  const non = async () => { throw new Error('Resend 422'); };
  await a('2026-06-03T11:00:00Z', () => traiterGroupes(b, { envoyer: non, maintenant: new Date('2026-06-03T11:00:00Z') }));
  assert.equal(lireG(b).clos, false, 'nouvel essai');
  const copie = structuredClone(b.tables);
  await a('2026-06-03T12:00:00Z', () => traiterGroupes(b, { envoyer: async m => { mails.push(m); }, maintenant: new Date('2026-06-03T12:00:00Z') }));
  assert.ok(mails[0].html.includes('2 of 2')); assert.ok(!mails[0].html.includes('Ines'));
  const c = fausseBase(copie, { reel: true });
  await a('2026-06-06T11:00:00Z', () => traiterGroupes(c, { envoyer: non, maintenant: new Date('2026-06-06T11:00:00Z') }));
  assert.equal(lireG(c).clos, true, 'on n’essaie pas sans fin');
});

test('ami retiré par erreur : il peut être remis, et sa place ne compte plus dans les 10', async () => {
  const b = base({ ...G, parts: [...G.parts.slice(0, 2), { ...G.parts[2], retire: true }, ...Array.from({ length: 7 }, (_, i) => ({ nom: 'N' + i, email: `n${i}@x.co`, t: 'tokN' + i + '00000000000' }))] });
  const r = await a('2026-06-01T12:00:00Z', () => poste(ajouter, { g: G.id, t: G.parts[0].t, ami: { nom: 'Ines', email: 'ines@x.co' } }));
  assert.equal(r.statusCode, 200, r.body);
  const v = JSON.parse(r.body);
  assert.equal(v.parts[2].retire, true); assert.ok(!v.parts[10].retire);
  assert.equal(lireG(b).parts[10].email, 'ines@x.co');
  assert.equal((await a('2026-06-01T12:00:00Z', () => poste(ajouter, { g: G.id, t: G.parts[0].t, ami: { nom: 'Ines', email: 'ines@x.co' } }))).statusCode, 400);
  assert.equal((await a('2026-06-01T12:00:00Z', () => poste(ajouter, { g: G.id, t: G.parts[0].t, ami: { nom: 'Z', email: 'z@x.co' } }))).statusCode, 409, 'toujours 10 personnes au plus');
});

test('soirée retirée de la vente : un groupe ne peut plus payer ni grandir, et personne n’est relancé', async () => {
  const b = base(), mails = []; sessions.length = 0; fermer();
  const r = await a('2026-06-01T12:00:00Z', () => poste(payer, { g: G.id, t: G.parts[1].t }));
  assert.equal(r.statusCode, 410, r.body); assert.equal(sessions.length, 0);
  assert.equal((await a('2026-06-01T12:00:00Z', () => poste(ajouter, { g: G.id, t: G.parts[0].t, ami: { nom: 'Bo', email: 'bo@x.co' } }))).statusCode, 409);
  await a('2026-06-02T10:30:00Z', () => traiterGroupes(b, { envoyer: async m => { mails.push(m); }, maintenant: new Date('2026-06-02T10:30:00Z') }));
  assert.equal(mails.length, 0);
});

test('groupe créé la veille : le délai s’arrête à la fin de la soirée ; soirée finie : refusé', async () => {
  const corps = { ticketId: BILLET, organisateur: { nom: 'Léa', email: 'lea@x.co' }, amis: [{ nom: 'Sam', email: 'sam@x.co' }] };
  const vide = () => { const b = fausseBase({ app_settings: [], event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [] }, { reel: true }); utiliserBase(b); return b; };
  let b = vide();
  const r = await a('2026-09-03T12:00:00Z', () => poste(creer, corps));
  assert.equal(r.statusCode, 200, r.body);
  const g = await groupes.lire(b, JSON.parse(r.body).groupe);
  assert.equal(g.expire, '2026-09-04T07:30:00.000Z', '3 h 30 à Washington');
  assert.ok(b.tables.event_ticket_reservations.every(x => x.expires_at === g.expire));
  const mails = [];
  await a('2026-09-03T13:00:00Z', () => traiterGroupes(b, { envoyer: async m => { mails.push(m); }, maintenant: new Date('2026-09-03T13:00:00Z') }));
  assert.equal(mails.length, 0, 'pas de rappel une heure après l’invitation');
  b = vide();
  assert.equal((await a('2026-09-04T09:00:00Z', () => poste(creer, corps))).statusCode, 409);
  assert.equal(b.tables.event_ticket_reservations.length, 0);
});

test('liste d’attente : soirée retirée de la vente, aucun « une place est revenue »', async () => {
  fermer();
  const b = fausseBase({ app_settings: [{ key: `site:liste:attente:${BILLET}:ana`, value: JSON.stringify({ email: 'ana@x.co' }) }] }, { reel: true }), mails = [];
  const o = { charger: async () => true, envoyer: async m => { mails.push(m); }, dispo: async () => ({ soldOut: false, activeTier: { id: 'tier_1', name: 'x' } }), liens: async () => new Map(), noms: async () => new Map(), fiches: async () => [], maintenant: new Date('2026-06-02T10:30:00Z') };
  await traiterAttente(b, o);
  assert.equal(mails.length, 0);
  cat.setVentePages(null);
  await traiterAttente(b, o);
  assert.equal(mails.length, 1, 'remise en vente : elle est prévenue');
});
