// Paiement groupé (un lien par ami) : création du groupe. Une place bloquée par personne pendant 48 h
// (réservation « grp_<groupe>_<n> »), prix de la release figé, un e-mail avec son lien à chacun.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle-de-test', SITE_URL: 'https://makenaevents.com', RESEND_API_KEY: 're_test', TICKET_FROM_EMAIL: 'tickets@makenaevents.com' });
const groupes = require('../netlify/functions/lib/groupes.js');
const { handler } = require('../netlify/functions/groupe-creer.js');

const BILLET = 'dc_welcome_party';
let ip = 0;
const envoi = corps => handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': `10.7.0.${++ip}` }, body: JSON.stringify(corps) });
const GROUPE = { ticketId: BILLET, organisateur: { nom: 'Léa', email: 'lea@exemple.com' }, amis: [{ nom: 'Sam', email: 'sam@exemple.com' }, { nom: 'Ines', email: 'ines@exemple.com' }] };

async function creer(corps = GROUPE, { tables = {}, erreurs = {} } = {}) {
  const base = fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [], ...tables }, { reel: true, erreurs });
  utiliserBase(base);
  const mails = [];
  const vrai = globalThis.fetch;
  globalThis.fetch = async (url, o) => { if (String(url).includes('resend')) { mails.push(JSON.parse(o.body)); return new Response('{}'); } return new Response('[]'); };
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  const err = console.error; console.error = () => {};
  try { return { r: await envoi(corps), base, mails }; }
  finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}

test('groupe de 3 : 3 places bloquées 48 h, prix figé, un lien par personne, e-mails à chacun', async () => {
  const { r, base, mails } = await creer();
  assert.equal(r.statusCode, 200, r.body);
  const { groupe, lien } = JSON.parse(r.body);
  const resas = base.tables.event_ticket_reservations;
  assert.equal(resas.length, 3);
  assert.deepEqual(resas.map(x => x.stripe_session_id), [0, 1, 2].map(k => `grp_${groupe}_${k}`));
  for (const x of resas) {
    assert.equal(x.ticket_id, BILLET);
    assert.equal(x.quantity, 1);
    assert.equal(x.status, 'pending');
    assert.equal(x.expires_at, '2026-06-03T12:00:00.000Z', '48 h');
  }
  const g = await groupes.lire(base, groupe);
  assert.equal(g.parts.length, 3);
  assert.equal(g.parts[0].nom, 'Léa');
  assert.equal(g.montant, resas[0].tier_amount, 'prix de la release figé');
  assert.ok(g.montant > 0);
  assert.equal(g.expire, '2026-06-03T12:00:00.000Z');
  assert.equal(new Set(g.parts.map(p => p.t)).size, 3, 'un jeton par personne');
  assert.ok(g.parts.every(p => /^[A-Za-z0-9_-]{16,}$/.test(p.t)));
  assert.equal(lien, `/groupe?g=${groupe}&t=${g.parts[0].t}`);
  assert.equal(mails.length, 3);
  assert.deepEqual(mails.map(m => m.to).sort(), ['ines@exemple.com', 'lea@exemple.com', 'sam@exemple.com']);
  const sam = mails.find(m => m.to === 'sam@exemple.com');
  assert.ok(sam.html.includes(`https://makenaevents.com/groupe?g=${groupe}&amp;t=${g.parts[1].t}`), 'Sam reçoit son propre lien');
  assert.ok(!sam.html.includes(g.parts[0].t), 'jamais le lien de l’organisateur chez un ami');
});

test('refus : billet inconnu, seul, plus de 10, e-mail invalide, e-mail en double', async () => {
  const cas = [
    { ...GROUPE, ticketId: 'inconnu_x' },
    { ...GROUPE, amis: [] },
    { ...GROUPE, amis: Array.from({ length: 10 }, (_, i) => ({ nom: 'A' + i, email: `a${i}@x.co` })) },
    { ...GROUPE, amis: [{ nom: 'Sam', email: 'pas-un-mail' }] },
    { ...GROUPE, amis: [{ nom: 'Sam', email: 'LEA@exemple.com' }] },
    { ...GROUPE, amis: [{ nom: '', email: 'sam@x.co' }] },
  ];
  for (const c of cas) {
    const { r, base } = await creer(c);
    assert.equal(r.statusCode, 400, JSON.stringify(c).slice(0, 80) + ' ' + r.body);
    assert.equal(base.tables.event_ticket_reservations.length, 0);
  }
});

test('plus assez de places pour tout le groupe : 409, rien de bloqué', async () => {
  /* toutes les releases pleines sauf 2 places dans la dernière : un groupe de 3 ne rentre pas */
  const cat = require('../netlify/functions/lib/ticket-catalog.js');
  const def = cat.getTicketDefinition(BILLET), paliers = cat.getTicketTiers(def);
  const vendus = paliers.flatMap((p, k) => Array.from({ length: p.capacity - (k === paliers.length - 1 ? 2 : 0) }, (_, i) => ({ id: `t${k}_${i}`, event_name: def.name, ticket_id: BILLET, ticket_tier_id: p.id, status: 'valid' })));
  const { r, base } = await creer(GROUPE, { tables: { event_tickets: vendus } });
  assert.equal(r.statusCode, 409, r.body);
  assert.equal(base.tables.event_ticket_reservations.filter(x => String(x.stripe_session_id).startsWith('grp_')).length, 0);
});

test('panne de la base à l’enregistrement : 500, places rendues', async () => {
  const { r, base } = await creer(GROUPE, { erreurs: { 'app_settings:upsert': { message: 'down' } } });
  assert.equal(r.statusCode, 500);
  const libres = base.tables.event_ticket_reservations.every(x => x.expires_at <= '2026-06-01T12:00:00.000Z');
  assert.ok(libres, 'aucune place gardée pour un groupe non enregistré');
});

test('vue publique : prénoms et statuts seulement, jamais les e-mails ni les jetons des autres', () => {
  const g = { id: 'g1', ticketId: BILLET, nomSoiree: 'Welcome Party', montant: 3900, devise: 'eur', expire: '2026-06-03T12:00:00.000Z',
    parts: [{ nom: 'Léa', email: 'lea@x.co', t: 'tokLea0000000000' }, { nom: 'Sam', email: 'sam@x.co', t: 'tokSam0000000000' }] };
  const statuts = ['paid', 'pending'];
  const ami = groupes.vuePublique(g, 'tokSam0000000000', statuts);
  assert.equal(ami.moi, 1);
  assert.equal(ami.organisateur, false);
  assert.deepEqual(ami.parts.map(p => [p.nom, p.statut]), [['Léa', 'paye'], ['Sam', 'attente']]);
  assert.ok(!JSON.stringify(ami).includes('@'), 'pas d’e-mail');
  assert.ok(!JSON.stringify(ami).includes('tokLea'), 'pas le jeton de l’organisateur');
  const orga = groupes.vuePublique(g, 'tokLea0000000000', statuts);
  assert.equal(orga.organisateur, true);
  assert.equal(orga.parts[1].t, 'tokSam0000000000', 'l’organisateur peut payer pour Sam');
  assert.equal(groupes.vuePublique(g, 'mauvais', statuts), null);
});

test('prénom avec un lien ou un message publicitaire : refusé (il part dans l’objet d’un e-mail MAKENA)', async () => {
  for (const nom of ['Win at prize-tel.com', 'https://x.co', 'www.gagne', 'Léa\u202Emoc']) {
    for (const corps of [{ ...GROUPE, organisateur: { nom, email: 'lea@exemple.com' } }, { ...GROUPE, amis: [{ nom, email: 'sam@exemple.com' }] }]) {
      const { r, mails } = await creer(corps);
      assert.equal(r.statusCode, 400, nom + ' ' + r.body);
      assert.equal(mails.length, 0);
    }
  }
  for (const nom of ['Jean-Marc', 'D’Angelo', 'Ada B.', 'Zoë', 'محمد']) assert.equal((await creer({ ...GROUPE, organisateur: { nom, email: 'lea@exemple.com' } })).r.statusCode, 200, nom);
});

const enAttente = (id, n, o = {}) => Array.from({ length: n }, (_, k) => ({ stripe_session_id: `grp_${id}_${k}`, ticket_id: BILLET, tier_id: 'x', quantity: 1, status: 'pending', expires_at: '2026-06-02T12:00:00.000Z', ...o }));
const groupeDe = (id, email) => ({ key: 'site:groupe:' + id, value: JSON.stringify({ id, ticketId: BILLET, parts: [{ nom: 'Léa', email, t: 'a'.repeat(20) }, { nom: 'Sam', email: 'sam@exemple.com', t: 'b'.repeat(20) }] }) });

test('double envoi : un organisateur qui n’a pas payé sa part n’ouvre pas un second groupe pour la même soirée', async () => {
  const tables = { event_ticket_reservations: enAttente('aaaaaaaaaaaa', 2), app_settings: [groupeDe('aaaaaaaaaaaa', 'lea@exemple.com')] };
  const { r, base } = await creer(GROUPE, { tables: structuredClone(tables) });
  assert.equal(r.statusCode, 409, r.body);
  assert.match(JSON.parse(r.body).error, /already have a group/i);
  assert.equal(base.tables.event_ticket_reservations.length, 2, 'aucune place de plus');
  /* sa part payée, groupe expiré, ou groupe d'une autre personne : possible */
  const payee = structuredClone(tables); payee.event_ticket_reservations[0].status = 'paid';
  assert.equal((await creer(GROUPE, { tables: payee })).r.statusCode, 200);
  const expire = structuredClone(tables); for (const x of expire.event_ticket_reservations) x.expires_at = '2026-05-31T12:00:00.000Z';
  assert.equal((await creer(GROUPE, { tables: expire })).r.statusCode, 200);
  assert.equal((await creer({ ...GROUPE, organisateur: { nom: 'Bo', email: 'bo@exemple.com' } }, { tables: structuredClone(tables) })).r.statusCode, 200);
});

test('places de groupe non payées : au plus la moitié de la soirée, le reste se vend toujours', async () => {
  const cat = require('../netlify/functions/lib/ticket-catalog.js');
  const capacite = cat.getTicketTiers(cat.getTicketDefinition(BILLET)).reduce((s, t) => s + t.capacity, 0), demi = Math.floor(capacite / 2);
  const essai = async n => (await creer(GROUPE, { tables: { event_ticket_reservations: enAttente('bbbbbbbbbbbb', n), app_settings: [groupeDe('bbbbbbbbbbbb', 'x@exemple.com')] } })).r;
  assert.equal((await essai(demi - 3)).statusCode, 200);
  const r = await essai(demi - 2);
  assert.equal(r.statusCode, 409, r.body);
  assert.match(JSON.parse(r.body).error, /book your own/i);
});
