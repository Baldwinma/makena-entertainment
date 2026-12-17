// Paiement groupé : l'organisateur retire un ami qui n'a pas payé, ou annule tout le groupe.
// Les places non payées repartent en vente tout de suite, les parts payées gardent leur billet ; un ami ne peut rien annuler.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
const groupes = require('../netlify/functions/lib/groupes.js');
const annuler = require('../netlify/functions/groupe-annuler.js');

const MAINTENANT = Date.parse('2026-06-01T12:00:00Z');
const G = { id: 'a1b2c3d4e5f6', ticketId: 'dc_welcome_party', tierId: 'tier_1', tierName: 'Tier 1', montant: 1500, devise: 'eur', nomSoiree: 'Welcome Party', packageEvents: [],
  cree: '2026-06-01T10:00:00.000Z', expire: '2026-06-03T10:00:00.000Z', rappel: false, clos: false,
  parts: [{ nom: 'Larry', email: 'larry@x.co', t: 'tokLarry00000000' }, { nom: 'Pat', email: 'pat@x.co', t: 'tokPat0000000000' }, { nom: 'Lio', email: 'lio@x.co', t: 'tokLio0000000000' }] };
const resa = (k, status = 'pending') => ({ id: 'r' + k, stripe_session_id: `grp_${G.id}_${k}`, ticket_id: G.ticketId, tier_id: 'tier_1', quantity: 1, status, expires_at: G.expire });

function base() {
  const b = fausseBase({ app_settings: [{ key: groupes.PREFIXE + G.id, value: JSON.stringify(G) }], event_ticket_reservations: [resa(0), resa(1, 'paid'), resa(2)] }, { reel: true });
  utiliserBase(b);
  return b;
}
const envois = [];
annuler.envoyer = async m => { envois.push(m); };
async function post(corps) {
  mock.timers.enable({ apis: ['Date'], now: MAINTENANT });
  const err = console.error; console.error = () => {};
  try { return await annuler.handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '10.9.0.' + Math.floor(Math.random() * 250) }, body: JSON.stringify(corps) }); }
  finally { console.error = err; mock.timers.reset(); }
}
const groupe = b => JSON.parse(b.tables.app_settings.find(l => l.key === groupes.PREFIXE + G.id).value);
const expiree = (b, k) => b.tables.event_ticket_reservations[k].expires_at <= new Date(MAINTENANT).toISOString();

test('l’organisateur retire Lio (non payé) : sa place repart en vente tout de suite, Lio reçoit un e-mail', async () => {
  const b = base(); envois.length = 0;
  const r = await post({ g: G.id, t: 'tokLarry00000000', ami: 2 });
  assert.equal(r.statusCode, 200, r.body);
  assert.ok(expiree(b, 2), 'réservation de Lio expirée');
  assert.ok(!expiree(b, 0), 'celle de Larry reste bloquée');
  assert.equal(groupe(b).parts[2].retire, true);
  assert.equal(JSON.parse(r.body).parts[2].statut, 'libere');
  assert.deepEqual(envois.map(m => m.to), ['lio@x.co']);
});

test('un ami payé ne peut pas être retiré', async () => {
  base();
  const r = await post({ g: G.id, t: 'tokLarry00000000', ami: 1 });
  assert.equal(r.statusCode, 409);
});

test('annuler le groupe : toutes les places non payées repartent, la part payée reste, le groupe est clos et marqué annulé', async () => {
  const b = base(); envois.length = 0;
  const r = await post({ g: G.id, t: 'tokLarry00000000' });
  assert.equal(r.statusCode, 200, r.body);
  assert.ok(expiree(b, 0) && expiree(b, 2), 'places non payées libérées');
  assert.equal(b.tables.event_ticket_reservations[1].status, 'paid', 'part payée intacte');
  const g = groupe(b);
  assert.equal(g.clos, true); assert.ok(g.annule);
  const v = JSON.parse(r.body);
  assert.ok(v.annule);
  assert.deepEqual(v.parts.map(p => p.statut), ['libere', 'paye', 'libere']);
  assert.deepEqual(envois.map(m => m.to), ['lio@x.co'], 'seuls les amis non payés (hors organisateur) sont prévenus');
});

test('un ami ne peut ni retirer ni annuler', async () => {
  const b = base();
  assert.equal((await post({ g: G.id, t: 'tokLio0000000000' })).statusCode, 403);
  assert.equal((await post({ g: G.id, t: 'tokLio0000000000', ami: 2 })).statusCode, 403);
  assert.ok(!expiree(b, 2) && !groupe(b).clos);
});

test('lien inconnu : 404 ; l’organisateur ne se retire pas lui-même', async () => {
  base();
  assert.equal((await post({ g: G.id, t: 'tokInconnu000000' })).statusCode, 404);
  assert.equal((await post({ g: G.id, t: 'tokLarry00000000', ami: 0 })).statusCode, 400);
});

test('la page du groupe annulé le dit (vue publique)', () => {
  const v = groupes.vuePublique({ ...G, clos: true, annule: '2026-06-01T12:00:00.000Z' }, 'tokPat0000000000', ['libre', 'paid', 'libre']);
  assert.ok(v.annule);
});
