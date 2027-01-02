// Paiement groupé : l'organisateur ajoute une personne à son groupe (même prix, même délai, e-mail avec son lien),
// ou ouvre un groupe pour une autre soirée avec les mêmes personnes (groupe-creer « depuis »).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle-de-test', SITE_URL: 'https://makenaevents.com', RESEND_API_KEY: 're_test', TICKET_FROM_EMAIL: 'tickets@makenaevents.com' });
const groupes = require('../netlify/functions/lib/groupes.js');
const creer = require('../netlify/functions/groupe-creer.js');
const ajouter = require('../netlify/functions/groupe-ajouter.js');

let ip = 0;
const poste = (h, corps) => h({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': `10.9.0.${++ip}` }, body: JSON.stringify(corps) });
const BILLET = 'dc_welcome_party', AUTRE = 'dc_brunch_day_party';

async function avecBase(fn) {
  const base = fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [] }, { reel: true });
  utiliserBase(base);
  const mails = [];
  const vrai = globalThis.fetch;
  globalThis.fetch = async (url, o) => { if (String(url).includes('resend')) { mails.push(JSON.parse(o.body)); return new Response('{}'); } return new Response('[]'); };
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  const err = console.error; console.error = () => {};
  try { return await fn(base, mails); }
  finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}
async function groupe(base, mails) {
  const r = await poste(creer.handler, { ticketId: BILLET, organisateur: { nom: 'Léa', email: 'lea@x.co' }, amis: [{ nom: 'Sam', email: 'sam@x.co' }] });
  assert.equal(r.statusCode, 200, r.body);
  const g = await groupes.lire(base, JSON.parse(r.body).groupe);
  mails.length = 0;
  return g;
}

test('ajouter une personne : nouvelle place au même prix et même délai, e-mail avec son lien, vue à jour', async () => avecBase(async (base, mails) => {
  const g = await groupe(base, mails);
  const r = await poste(ajouter.handler, { g: g.id, t: g.parts[0].t, ami: { nom: 'Ines', email: 'INES@x.co ' } });
  assert.equal(r.statusCode, 200, r.body);
  const v = JSON.parse(r.body);
  assert.deepEqual(v.parts.map(p => [p.nom, p.statut]), [['Léa', 'attente'], ['Sam', 'attente'], ['Ines', 'attente']]);
  const resa = base.tables.event_ticket_reservations.find(x => x.stripe_session_id === `grp_${g.id}_2`);
  assert.equal(resa.status, 'pending');
  assert.equal(resa.expires_at, g.expire, 'même délai que le groupe');
  assert.equal(resa.tier_amount, g.montant, 'même prix');
  const g2 = await groupes.lire(base, g.id);
  assert.equal(g2.parts[2].email, 'ines@x.co');
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'ines@x.co');
  assert.ok(mails[0].html.includes(g2.parts[2].t));
}));

test('ajouter : refus (ami 403, jeton inconnu 404, e-mail déjà dans le groupe, e-mail invalide, groupe annulé)', async () => avecBase(async (base, mails) => {
  const g = await groupe(base, mails);
  assert.equal((await poste(ajouter.handler, { g: g.id, t: g.parts[1].t, ami: { nom: 'X', email: 'x@x.co' } })).statusCode, 403);
  assert.equal((await poste(ajouter.handler, { g: g.id, t: 'inconnuAAAAAAAAAAAAAA', ami: { nom: 'X', email: 'x@x.co' } })).statusCode, 404);
  assert.equal((await poste(ajouter.handler, { g: g.id, t: g.parts[0].t, ami: { nom: 'Sam 2', email: 'sam@x.co' } })).statusCode, 400);
  assert.equal((await poste(ajouter.handler, { g: g.id, t: g.parts[0].t, ami: { nom: 'X', email: 'pas-un-email' } })).statusCode, 400);
  assert.equal((await poste(ajouter.handler, { g: g.id, t: g.parts[0].t, ami: { nom: '', email: 'y@x.co' } })).statusCode, 400);
  await groupes.ecrire(base, { ...(await groupes.lire(base, g.id)), annule: '2026-06-01T12:00:00Z', clos: true });
  assert.equal((await poste(ajouter.handler, { g: g.id, t: g.parts[0].t, ami: { nom: 'X', email: 'x@x.co' } })).statusCode, 409);
  assert.equal(base.tables.event_ticket_reservations.length, 2, 'aucune place prise');
  assert.equal(mails.length, 0);
}));

test('autre soirée : nouveau groupe avec les mêmes personnes (hors retirés), organisateur seulement', async () => avecBase(async (base, mails) => {
  const g = await groupe(base, mails);
  await groupes.ecrire(base, { ...(await groupes.lire(base, g.id)), parts: [...g.parts, { nom: 'Bo', email: 'bo@x.co', t: 'jetonBoAAAAAAAAAAAAAA', retire: true }] });
  assert.equal((await poste(creer.handler, { ticketId: AUTRE, depuis: { g: g.id, t: g.parts[1].t } })).statusCode, 403);
  const r = await poste(creer.handler, { ticketId: AUTRE, depuis: { g: g.id, t: g.parts[0].t } });
  assert.equal(r.statusCode, 200, r.body);
  const n = await groupes.lire(base, JSON.parse(r.body).groupe);
  assert.equal(n.ticketId, AUTRE);
  assert.deepEqual(n.parts.map(p => p.email), ['lea@x.co', 'sam@x.co']);
  assert.ok(n.parts.every(p => !g.parts.some(q => q.t === p.t)), 'nouveaux jetons');
  assert.equal(mails.length, 2);
}));

test('même équipe : chaque groupe connaît les autres, chacun voit SON lien pour chaque soirée (jamais celui d’un autre)', async () => avecBase(async (base, mails) => {
  const etat = require('../netlify/functions/groupe-etat.js');
  const g = await groupe(base, mails);
  const r = await poste(creer.handler, { ticketId: AUTRE, depuis: { g: g.id, t: g.parts[0].t } });
  const n = await groupes.lire(base, JSON.parse(r.body).groupe);
  assert.deepEqual(n.equipe, [g.id]);
  assert.deepEqual((await groupes.lire(base, g.id)).equipe, [n.id]);
  const vue = async (id, t) => JSON.parse((await etat.handler({ httpMethod: 'GET', headers: { 'x-nf-client-connection-ip': `10.9.1.${++ip}` }, queryStringParameters: { g: id, t } })).body);
  const sam = await vue(g.id, g.parts[1].t);
  assert.equal(sam.equipe.length, 2);
  assert.deepEqual(sam.equipe.map(e => e.actuel === true), [true, false]);
  const autre = sam.equipe[1];
  assert.equal(autre.lien, `/groupe?g=${n.id}&t=${n.parts[1].t}`, 'le lien de Sam dans l’autre groupe');
  assert.equal(autre.total, 2); assert.equal(autre.payes, 0);
  assert.ok(!JSON.stringify(sam.equipe).includes(n.parts[0].t), 'jamais le jeton de l’organisateur');
  assert.ok(!JSON.stringify(sam.equipe).includes('@'), 'jamais d’e-mail');
  const seul = await vue(g.id, g.parts[0].t);
  assert.equal(seul.equipe[1].lien, `/groupe?g=${n.id}&t=${n.parts[0].t}`);
}));

test('ajout : un prénom avec un lien est refusé', async () => {
  const { nomSuspect } = (await import('node:module')).createRequire(import.meta.url)('../netlify/functions/lib/groupes.js');
  assert.ok(nomSuspect('Claim at tel-site.com') && nomSuspect('a\u0007b'));
  assert.ok(!nomSuspect('Ada B.') && !nomSuspect('Jean-Marc'));
  assert.match((await import('node:fs')).readFileSync(new URL('../netlify/functions/groupe-ajouter.js', import.meta.url), 'utf8'), /nomSuspect\(nom\)/);
});
