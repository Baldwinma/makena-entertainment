// Scan : un billet est comparé à la soirée choisie par son identifiant, pas par son nom
// (les deux « Brunch & Day Party » du 6 et du 13 juin ne se confondent plus) ; les soirées Portimão sont scannables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const jeton = { authorization: 'Bearer ' + createAdminToken('lea') };

const BRUNCH = 'Brunch & Day Party';
const billets = () => [
  { ticket_code: 'MKN-B6-01', ticket_id: 'pt27_brunch_day_party_june_6', event_name: BRUNCH, status: 'valid', checked_in: false, created_at: '2027-01-01T00:00:00Z' },
  { ticket_code: 'MKN-B13-01', ticket_id: 'pt27_brunch_day_party_june_13', event_name: BRUNCH, status: 'valid', checked_in: false, created_at: '2027-01-01T00:00:00Z' },
  { ticket_code: 'MKN-OLD-01', event_name: BRUNCH, status: 'valid', checked_in: false, created_at: '2027-01-01T00:00:00Z' },
];
async function appeler(fichier, evt) {
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
  const vrai = globalThis.fetch, err = console.error;
  globalThis.fetch = async () => new Response('[]'); console.error = () => {};
  try { return await require('../netlify/functions/' + fichier).handler({ headers: jeton, ...evt }); }
  finally { globalThis.fetch = vrai; console.error = err; }
}
const entrer = (ticket, eventId) => appeler('check-in-ticket.js', { httpMethod: 'POST', body: JSON.stringify({ ticket, eventId, eventName: BRUNCH }) });
const verifier = (ticket, eventId) => appeler('validate-ticket.js', { httpMethod: 'GET', queryStringParameters: { ticket, eventId, eventName: BRUNCH } });

test('entrée : billet du 13 juin refusé au brunch du 6 juin malgré le même nom, accepté au 13', async () => {
  utiliserBase(fausseBase({ event_tickets: billets() }));
  const non = await entrer('MKN-B13-01', 'pt27_brunch_day_party_june_6');
  assert.equal(non.statusCode, 409, non.body);
  assert.equal(JSON.parse(non.body).status, 'wrong_event');
  const oui = await entrer('MKN-B13-01', 'pt27_brunch_day_party_june_13');
  assert.equal(oui.statusCode, 200, oui.body);
});

test('vérification sans entrée : même règle par identifiant', async () => {
  utiliserBase(fausseBase({ event_tickets: billets() }));
  assert.equal((await verifier('MKN-B6-01', 'pt27_brunch_day_party_june_13')).statusCode, 409);
  assert.equal((await verifier('MKN-B6-01', 'pt27_brunch_day_party_june_6')).statusCode, 200);
});

test('ancien billet sans identifiant : comparé au nom de la soirée choisie (comme avant)', async () => {
  utiliserBase(fausseBase({ event_tickets: billets() }));
  assert.equal((await entrer('MKN-OLD-01', 'pt27_brunch_day_party_june_6')).statusCode, 200);
  utiliserBase(fausseBase({ event_tickets: billets() }));
  assert.equal((await entrer('MKN-OLD-01', 'pt27_welcome_party')).statusCode, 409);
});

test('liste du scan : soirées Portimão présentes (pas les pass), comptées par identifiant, billets avec leur soirée', async () => {
  utiliserBase(fausseBase({ event_tickets: billets(), eventbrite_imports: [] }));
  const r = await appeler('admin-events.js', { httpMethod: 'GET' });
  assert.equal(r.statusCode, 200, r.body);
  const { events, attendees } = JSON.parse(r.body);
  const b6 = events.find(e => e.id === 'pt27_brunch_day_party_june_6'), b13 = events.find(e => e.id === 'pt27_brunch_day_party_june_13');
  assert.ok(b6 && b13, 'deux brunchs listés');
  assert.ok(events.some(e => e.id === 'pt27_welcome_party'));
  assert.ok(!events.some(e => e.id.startsWith('pt27_pass')));
  assert.equal(b13.totalTickets, 1);
  assert.equal(b6.totalTickets, 2, 'le billet sans identifiant va à la première soirée de ce nom');
  assert.equal(attendees.find(a => a.ticketCode === 'MKN-B13-01').eventId, 'pt27_brunch_day_party_june_13');
});

test('écran Scan : deux soirées de même nom séparées (acheteurs et identifiant envoyé), 375 et 1280', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(), b = await chromium.launch();
  const json = (status, corps) => ({ status, contentType: 'application/json', body: JSON.stringify(corps) });
  const EVENTS = { events: [{ id: 'b6', name: 'RNB Day Party', date: 'June 6, 2027', totalTickets: 1, checkedInTickets: 0 }, { id: 'b13', name: BRUNCH, date: 'June 13, 2027', totalTickets: 1, checkedInTickets: 0 }],
    attendees: [{ ticketCode: 'MKN-B6-01', eventId: 'b6', eventName: BRUNCH, holderName: 'Ama', source: 'makena' }, { ticketCode: 'MKN-B13-01', eventId: 'b13', eventName: BRUNCH, holderName: 'Kojo', source: 'makena' }], recentScans: [] };
  try {
    for (const largeur of [375, 1280]) {
      const envoyes = [];
      const p = await ouvrirAdmin(b, srv, { largeur, routes: {
        '**/.netlify/functions/admin-events': r => r.fulfill(json(200, EVENTS)),
        '**/.netlify/functions/check-in-ticket': r => { envoyes.push(JSON.parse(r.request().postData())); r.fulfill(json(200, { status: 'checked_in', ticket: { ticket_code: 'MKN-B13-01' } })); },
      } });
      await p.goto(srv.url + '/admin#/scan');
      await p.waitForSelector('#sc-soiree option[value="b13"]', { state: 'attached' });
      await p.selectOption('#sc-soiree', 'b13');
      assert.deepEqual(await p.$$eval('[data-sc-acheteurs] li', l => l.map(x => x.textContent)).then(t => t.map(x => /Kojo/.test(x))), [true]);
      await p.fill('#sc-code', 'MKN-B13-01'); await p.click('[data-sc-entrer]');
      await p.waitForSelector('[data-sc-resultat][open].sc-res--ok');
      assert.deepEqual(envoyes[0], { ticket: 'MKN-B13-01', eventId: 'b13', eventName: BRUNCH });
      await p.context().close();
    }
  } finally { await b.close(); srv.close(); }
});

test('scan réussi ou déjà fait : la réponse porte le nom affiché sur le site, pas le nom gardé à l’achat', async () => {
  const { nomsAffiches } = await import('../netlify/functions/lib/site/contenu.mjs');
  const attendu = (await nomsAffiches(async () => null)).get('pt27_brunch_day_party_june_6');
  assert.ok(attendu);
  const vieux = () => billets().map(b => ({ ...b, event_name: 'Ancien nom' }));
  utiliserBase(fausseBase({ event_tickets: vieux() }));
  const oui = await entrer('MKN-B6-01', 'pt27_brunch_day_party_june_6');
  assert.equal(oui.statusCode, 200, oui.body);
  assert.equal(JSON.parse(oui.body).ticket.event_name, attendu);
  const deja = await entrer('MKN-B6-01', 'pt27_brunch_day_party_june_6');
  assert.equal(JSON.parse(deja.body).ticket.event_name, attendu);
  utiliserBase(fausseBase({ event_tickets: vieux() }));
  assert.equal(JSON.parse((await verifier('MKN-B6-01', 'pt27_brunch_day_party_june_6')).body).ticket.event_name, attendu);
});
