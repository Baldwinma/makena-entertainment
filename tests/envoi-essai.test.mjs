// E-mail groupé d'une soirée : « Envoyer un essai » n'écrit qu'à l'adresse donnée, sujet marqué [TEST],
// sans toucher aux acheteurs ; adresse invalide refusée.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
process.env.UNSUBSCRIBE_SECRET = 'secret-de-test-desinscription-0001'; // sans lien de désinscription, aucun envoi groupé (424)
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { listTicketDefinitions } = require('../netlify/functions/lib/ticket-catalog.js');

function reseau() {
  const envois = []; const vrai = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    if (String(u).includes('api.resend.com')) { envois.push(...[].concat(JSON.parse(o.body))); return new Response('{"id":"e1"}', { status: 200 }); }
    return new Response('[]', { status: 200 });
  };
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  process.env.RESEND_API_KEY = 're'; process.env.TICKET_FROM_EMAIL = 'tickets@makenaevents.com';
  return { envois, fin: () => { globalThis.fetch = vrai; for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'TICKET_FROM_EMAIL']) delete process.env[k]; } };
}

const def = listTicketDefinitions()[0];
const appel = corps => require('../netlify/functions/admin-event-blast.js').handler({
  httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, queryStringParameters: { eventId: def.id }, body: JSON.stringify({ eventId: def.id, ...corps }),
});

test('essai : un seul e-mail, à l’adresse donnée, sujet [TEST], {name} remplacé', async () => {
  const n = reseau();
  utiliserBase(fausseBase({ event_tickets: [{ holder_name: 'Ada L', holder_email: 'ada@example.com', ticket_code: 'A1', event_name: def.name, status: 'valid' }], eventbrite_imports: [] }));
  let r;
  try { r = await appel({ subject: 'New venue', body: 'Hi {name}', test: 'moi@makenaevents.com' }); } finally { n.fin(); }
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(n.envois.map(e => e.to), ['moi@makenaevents.com']);
  assert.equal(n.envois[0].subject, '[TEST] New venue');
  assert.match(n.envois[0].html, /Hi Ada/);
  assert.equal(JSON.parse(r.body).test, true);
});

test('essai : adresse invalide refusée, rien n’est envoyé', async () => {
  const n = reseau();
  utiliserBase(fausseBase({ event_tickets: [], eventbrite_imports: [] }));
  let r;
  try { r = await appel({ subject: 'S', body: 'B', test: 'pas-une-adresse' }); } finally { n.fin(); }
  assert.equal(r.statusCode, 400);
  assert.equal(n.envois.length, 0);
});

/** Resend simulé : note chaque appel ; `refuser(n)` fait échouer l'appel n (0, 1…). */
function reseauLots(refuser = () => false) {
  const appels = []; const vrai = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const url = String(u);
    if (url.includes('api.resend.com')) {
      const n = appels.push({ url, corps: JSON.parse(o.body) }) - 1;
      if (refuser(n)) return new Response('{"message":"rate limit"}', { status: 429 });
      const c = JSON.parse(o.body);
      return new Response(JSON.stringify(Array.isArray(c) ? { data: c.map((_, i) => ({ id: 'e' + i })) } : { id: 'e1' }), { status: 200 });
    }
    return new Response('[]', { status: 200 });
  };
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  process.env.RESEND_API_KEY = 're'; process.env.TICKET_FROM_EMAIL = 'tickets@makenaevents.com'; process.env.PAUSE_LOTS_MS = '0';
  return { appels, fin: () => { globalThis.fetch = vrai; for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'TICKET_FROM_EMAIL', 'PAUSE_LOTS_MS']) delete process.env[k]; } };
}

const acheteurs = n => Array.from({ length: n }, (_, i) => ({ holder_name: 'P' + i, holder_email: `p${i}@example.com`, ticket_code: 'T' + i, event_name: def.name, status: 'valid' }));

test('envoi à tous : par lots de 100 (2 appels pour 150), chacun personnalisé', async () => {
  const n = reseauLots();
  utiliserBase(fausseBase({ event_tickets: acheteurs(150), eventbrite_imports: [] }));
  let r;
  try { r = await appel({ subject: 'S', body: 'Hi {name}' }); } finally { n.fin(); }
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(n.appels.map(a => [a.url.endsWith('/emails/batch'), a.corps.length]), [[true, 100], [true, 50]]);
  assert.match(n.appels[1].corps[0].html, /Hi P100/);
  assert.equal(n.appels[1].corps[0].to, 'p100@example.com');
  assert.deepEqual(JSON.parse(r.body), { sent: 150, failed: [], total: 150, excluded: 0 });
});

test('envoi à tous : un lot refusé compte ses adresses en échec, les autres partent', async () => {
  const n = reseauLots(i => i === 1);
  utiliserBase(fausseBase({ event_tickets: acheteurs(120), eventbrite_imports: [] }));
  let r;
  try { r = await appel({ subject: 'S', body: 'B' }); } finally { n.fin(); }
  const c = JSON.parse(r.body);
  assert.equal(c.sent, 100);
  assert.equal(c.failed.length, 20);
  assert.equal(c.failed[0].email, 'p100@example.com');
});

test('annonce séjour : par lots aussi', async () => {
  const n = reseauLots();
  utiliserBase(fausseBase({ trip_interests: Array.from({ length: 101 }, (_, i) => ({ first_name: 'A' + i, last_name: null, email: `a${i}@example.com` })) }));
  let r;
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') }); // avant la fin de Punta Cana 2026 : l'annonce par défaut est encore d'actualité
  try { r = await require('../netlify/functions/admin-trip-blast.js').handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: '{}' }); } finally { mock.timers.reset(); n.fin(); }
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual(n.appels.map(a => a.corps.length), [100, 1]);
  assert.equal(JSON.parse(r.body).sent, 101);
});

test('annonce séjour : essai à une seule adresse, sujet [TEST], sans écrire aux contacts', async () => {
  const n = reseauLots();
  utiliserBase(fausseBase({ trip_interests: [{ first_name: 'Ada', last_name: null, email: 'ada@example.com' }] }));
  let r;
  try { r = await require('../netlify/functions/admin-trip-blast.js').handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify({ test: 'moi@makenaevents.com' }) }); } finally { n.fin(); }
  assert.equal(r.statusCode, 200, r.body);
  const envois = n.appels.flatMap(a => a.corps);
  assert.deepEqual(envois.map(e => e.to), ['moi@makenaevents.com']);
  assert.match(envois[0].subject, /^\[TEST\] /);
  assert.equal(JSON.parse(r.body).test, true);
});

test('annonce séjour : adresse d’essai invalide refusée', async () => {
  const n = reseauLots();
  utiliserBase(fausseBase({ trip_interests: [] }));
  let r;
  try { r = await require('../netlify/functions/admin-trip-blast.js').handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify({ test: 'x@y' }) }); } finally { n.fin(); }
  assert.equal(r.statusCode, 400);
  assert.equal(n.appels.length, 0);
});

test('annonce séjour : requête illisible refusée, aucun envoi à toute la liste', async () => {
  const n = reseauLots();
  utiliserBase(fausseBase({ trip_interests: [{ first_name: 'Ada', last_name: null, email: 'ada@example.com' }] }));
  let r;
  try { r = await require('../netlify/functions/admin-trip-blast.js').handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: '{"test":"moi@makenaevents.com"' }); } finally { n.fin(); }
  assert.equal(r.statusCode, 400, r.body);
  assert.equal(n.appels.length, 0);
});

test('annonce séjour restée sur Punta Cana 2026 après la fin du séjour : envoi à tous refusé, essai toujours possible', async () => {
  const n = reseauLots();
  utiliserBase(fausseBase({ trip_interests: [{ first_name: 'Ada', last_name: null, email: 'ada@example.com' }] }));
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-11T12:00:00Z') });
  const { handler } = require('../netlify/functions/admin-trip-blast.js');
  const poster = corps => handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify(corps) });
  try {
    const tous = await poster({});
    assert.equal(tous.statusCode, 409, tous.body);
    assert.match(JSON.parse(tous.body).error, /Punta Cana 2026/);
    assert.equal(n.appels.length, 0);
    const essai = await poster({ test: 'moi@makenaevents.com' });
    assert.equal(essai.statusCode, 200, essai.body);
  } finally { mock.timers.reset(); n.fin(); }
});

test('lots : une adresse refusée n’empêche pas les 99 autres (validation permissive, erreurs par index)', async () => {
  const { envoyerParLots } = require('../netlify/functions/lib/envoi-lots.js');
  const vrai = globalThis.fetch; const entetes = [];
  globalThis.fetch = async (u, o) => {
    entetes.push(o.headers);
    const c = JSON.parse(o.body);
    return new Response(JSON.stringify({ data: c.filter((_, i) => i !== 1).map((_, i) => ({ id: 'e' + i })), errors: [{ index: 1, message: 'Invalid `to` field' }] }), { status: 200 });
  };
  process.env.PAUSE_LOTS_MS = '0';
  let r;
  try { r = await envoyerParLots(['a@x.com', 'b@gmail', 'c@x.com'].map(to => ({ from: 'f@x.com', to, subject: 's', html: 'h' }))); } finally { globalThis.fetch = vrai; delete process.env.PAUSE_LOTS_MS; }
  assert.deepEqual(r.map(x => x.ok), [true, false, true]);
  assert.match(r[1].error, /Invalid/);
  assert.equal(entetes[0]['x-batch-validation'], 'permissive');
});

test('lots : clé d’idempotence stable par lot (un nouvel essai après coupure ne double pas l’envoi)', async () => {
  const { envoyerParLots } = require('../netlify/functions/lib/envoi-lots.js');
  const vrai = globalThis.fetch; const cles = [];
  globalThis.fetch = async (u, o) => { cles.push(o.headers['Idempotency-Key']); return new Response(JSON.stringify({ data: JSON.parse(o.body).map(() => ({ id: 'e' })) }), { status: 200 }); };
  process.env.PAUSE_LOTS_MS = '0';
  const m = [{ from: 'f@x.com', to: 'a@x.com', subject: 's', html: 'h' }];
  try {
    await envoyerParLots(m, { idempotence: 'envoi-1234567' }); await envoyerParLots(m, { idempotence: 'envoi-1234567' });
    await envoyerParLots([{ ...m[0], subject: 'autre' }], { idempotence: 'envoi-1234567' });
    /* même message, nouveau clic (nouvel envoi) : il doit repartir */
    await envoyerParLots(m, { idempotence: 'envoi-7654321' });
  } finally { globalThis.fetch = vrai; delete process.env.PAUSE_LOTS_MS; }
  assert.ok(cles[0] && cles[0].length >= 16);
  assert.equal(cles[0], cles[1], 'même clic rejoué : pas de double envoi');
  assert.notEqual(cles[0], cles[2]);
  assert.notEqual(cles[0], cles[3], 'renvoi volontaire le même jour : nouvelle clé');
});

test('essai : sans clé d’idempotence (deux essais identiques partent tous les deux)', async () => {
  const n = reseauLots(); const vrai = globalThis.fetch; const cles = [];
  globalThis.fetch = async (u, o) => { if (String(u).includes('resend')) cles.push(o.headers['Idempotency-Key']); return vrai(u, o); };
  utiliserBase(fausseBase({ event_tickets: [], eventbrite_imports: [] }));
  try { await appel({ subject: 'S', body: 'B', test: 'moi@makenaevents.com' }); } finally { globalThis.fetch = vrai; n.fin(); }
  assert.deepEqual(cles, [undefined]);
});

test('annonce séjour : même annonce renvoyée par un nouveau clic → nouvelle clé ; doublons d’adresse écrits une fois', async () => {
  const cles = []; const n = reseauLots(); const vrai = globalThis.fetch;
  globalThis.fetch = async (u, o) => { if (String(u).includes('resend')) cles.push(o.headers['Idempotency-Key']); return vrai(u, o); };
  utiliserBase(fausseBase({ trip_interests: [{ first_name: 'A', last_name: null, email: 'a@example.com' }, { first_name: 'A', last_name: null, email: 'A@Example.com ' }, { first_name: 'B', last_name: null, email: 'b@example.com' }] }));
  const envoi = id => require('../netlify/functions/admin-trip-blast.js').handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify({ envoi: id }) });
  let r;
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') }); // avant la fin de Punta Cana 2026 : l'annonce par défaut est encore d'actualité
  try { r = await envoi('clic-aaaaaaaa'); await envoi('clic-bbbbbbbb'); } finally { mock.timers.reset(); globalThis.fetch = vrai; n.fin(); }
  assert.equal(JSON.parse(r.body).total, 2);
  assert.equal(n.appels[0].corps.length, 2);
  assert.notEqual(cles[0], cles[1]);
});
