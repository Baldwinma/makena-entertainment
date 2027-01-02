// Envois repris ou redemandés : réinscription après désinscription, e-mail du lendemain jamais en double, un VIP en erreur n'arrête pas les autres.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com', SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_ROLE_KEY: 'k', ADMIN_SESSION_SECRET: 'secret-de-test-assez-long', PAUSE_LOTS_MS: '0', TICKET_FROM_EMAIL: 't@x.co', RESEND_API_KEY: 'x' });
const F = f => require('../netlify/functions/' + f);

test('désinscrite puis de nouveau « Get notified » : l’alerte demandée part, et elle seule ; désinscrite ensuite : plus rien', async () => {
  const b = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(b);
  const { cle } = F('lib/desinscription.js'), { traiterOuvertures } = F('ouverture-alerte.js');
  const marques = new Map([['ana@x.co', '2026-01-01T00:00:00Z'], ['cat@x.co', '2099-01-01T00:00:00Z'], ['old@x.co', '2026-01-01T00:00:00Z']].map(([m, t]) => [cle(m), { t, source: 'lien' }]));
  let ip = 0;
  for (const email of ['ana@x.co', 'bob@x.co', 'cat@x.co']) assert.equal((await F('liste-courte.js').handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': '10.8.0.' + ++ip }, body: JSON.stringify({ email, liste: 'notif:paris' }) })).statusCode, 200);
  b.tables.app_settings.push({ key: 'site:liste:notif:paris:old', value: JSON.stringify({ email: 'old@x.co', liste: 'notif:paris', t: '2025-12-01T00:00:00Z' }) });
  const envois = [];
  await traiterOuvertures(b, { env: { ...process.env, UNSUBSCRIBE_SECRET: 'secret-de-test-assez-long-123' }, charger: async () => {}, maintenant: new Date('2027-02-01T12:00:00Z'),
    ouvertes: async () => new Map([['paris', { chemin: '/paris', ville: 'Paris', debut: '2027-06-18', fin: '2027-06-22', billets: ['b1'] }]]), dispo: async () => ({ soldOut: false, activeTier: { id: 't' } }), fermee: () => false,
    lireDesinscrits: async () => new Set(marques.keys()), lireMarque: async k => marques.get(k) ?? null, envoyer: async m => { envois.push(...m.map(x => x.to)); return m.map(x => ({ email: x.to, ok: true })); } });
  assert.deepEqual(envois.sort(), ['ana@x.co', 'bob@x.co']);
});

test('e-mail du lendemain : réponse perdue, le lot rejoué est reconnu et ne part pas deux fois ; le lien d’avis s’ouvre toujours', async () => {
  const avis = F('lib/avis.js'), vus = new Set(), vraiFetch = globalThis.fetch;
  let livres = 0, n = 0;
  globalThis.fetch = async (u, o) => {
    if (String(u).includes('resend')) { const k = new Headers(o.headers).get('idempotency-key'); if (!vus.has(k)) { vus.add(k); livres += JSON.parse(o.body).length; } if (++n === 1) throw new Error('timeout'); }
    return new Response(JSON.stringify({ data: [] }));
  };
  try {
    const def = { id: 'pt27_welcome_party', name: 'W', date: 'June 5, 2027' };
    const b = fausseBase({ app_settings: [], event_tickets: ['a', 'b', 'c'].map(x => ({ ticket_code: x, ticket_id: def.id, holder_email: x + '@x.co', status: 'valid' })) }, { reel: true });
    for (const h of ['10:17', '10:37', '10:57']) await F('rappels-soirees.js').traiterRappels(b, { definitions: () => [def], maintenant: new Date(`2027-06-06T${h}:00Z`), liens: async () => new Map(), noms: async () => new Map(), fiches: async () => new Map(), charger: async () => {} });
  } finally { globalThis.fetch = vraiFetch; }
  assert.equal(livres, 3);
  assert.deepEqual(avis.lireJeton(avis.jeton('b1', 'Ana@x.co')), { billet: 'b1', email: 'ana@x.co' });
  assert.notEqual(avis.jeton('b1', 'a@x.co'), avis.jeton('b2', 'a@x.co'));
});

test('soirée ajoutée au pass VIP : un VIP en erreur n’empêche pas les suivants', async () => {
  const c = F('lib/ticket-catalog.js'), d = c.listTicketDefinitions().find(x => x.toutes), soirees = c.getPackageEventDefinitions(d.id);
  const vip = code => soirees.slice(1).map((s, i) => ({ ticket_code: `MKN-${code}-V${String(i + 1).padStart(2, '0')}`, ticket_id: s.id, status: 'valid', order_id: code }));
  const b = fausseBase({ event_tickets: [...vip('ABCDEFGHJK'), ...vip('BBCDEFGHJK')] }, { reel: true }), from = b.from;
  let n = 0;
  b.from = t => { const q = from(t), ins = q.insert; q.insert = v => (++n === 1 ? Promise.resolve({ error: { code: 'X', message: 'refusé' } }) : ins(v)); return q; };
  const vraiFetch = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  try { assert.ok((await F('lib/vip-soirees.js').completerTousLesVip(b)).ajoutees >= 1); } finally { globalThis.fetch = vraiFetch; }
});
