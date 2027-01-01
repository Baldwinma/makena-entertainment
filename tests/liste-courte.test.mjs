// Listes courtes : inscription avec l'e-mail seul (« notif:<page> ») et liste d'attente d'une soirée complète (« attente:<billet> »).
// Une ligne app_settings par inscrit (clé « site:liste:<liste>:<empreinte> ») : pas de table, pas de doublon, invisible dans Réglages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.SUPABASE_URL = 'https://x.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle-de-test';
const { handler } = require('../netlify/functions/liste-courte.js');
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');

let ip = 0;
const envoi = corps => handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': `10.9.0.${++ip}` }, body: JSON.stringify(corps) });
const unBillet = () => (catalogue.listTicketDefinitions()[0] || {}).id;

test('inscription e-mail seul : une ligne site:liste:notif:<page>:<empreinte>, deux envois = une seule ligne', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true });
  utiliserBase(base);
  const r1 = await envoi({ email: ' Ana@Exemple.com ', liste: 'notif:paris' });
  const r2 = await envoi({ email: 'ana@exemple.com', liste: 'notif:paris' });
  assert.equal(r1.statusCode, 200);
  assert.equal(r2.statusCode, 200);
  const lignes = base.tables.app_settings.filter(x => x.key.startsWith('site:liste:')); /* la cloche de l'Admin a sa propre ligne */
  assert.equal(lignes.length, 1);
  assert.match(lignes[0].key, /^site:liste:notif:paris:[0-9a-f]{16}$/);
  const v = JSON.parse(lignes[0].value);
  assert.equal(v.email, 'ana@exemple.com');
  assert.equal(v.liste, 'notif:paris');
});

test('liste d’attente : billet du catalogue accepté, billet inconnu refusé', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true });
  utiliserBase(base);
  const id = unBillet();
  assert.ok(id, 'le catalogue a au moins un billet');
  assert.equal((await envoi({ email: 'b@exemple.com', liste: `attente:${id}` })).statusCode, 200);
  assert.equal((await envoi({ email: 'b@exemple.com', liste: 'attente:billet_qui_n_existe_pas' })).statusCode, 400);
  assert.equal(base.tables.app_settings.filter(x => x.key.startsWith('site:liste:')).length, 1);
});

test('refus : e-mail invalide, liste mal formée, méthode GET', async () => {
  utiliserBase(fausseBase({ app_settings: [] }, { reel: true }));
  assert.equal((await envoi({ email: 'pas-un-email', liste: 'notif:paris' })).statusCode, 400);
  assert.equal((await envoi({ email: 'a@b.co', liste: 'autre:paris' })).statusCode, 400);
  assert.equal((await envoi({ email: 'a@b.co', liste: 'notif:../x' })).statusCode, 400);
  assert.equal((await envoi({ email: 'a'.repeat(260) + '@b.co', liste: 'notif:paris' })).statusCode, 400);
  assert.equal((await handler({ httpMethod: 'GET', headers: {} })).statusCode, 405);
});

test('panne de la base : 500, pas de faux succès', async () => {
  utiliserBase(fausseBase({ app_settings: [] }, { erreurs: { 'app_settings:upsert': { message: 'down' } } }));
  assert.equal((await envoi({ email: 'c@exemple.com', liste: 'notif:paris' })).statusCode, 500);
});

test('sign-up : liste membres:site avec prénom, nom, téléphone ; renvoi = une seule ligne', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true });
  utiliserBase(base);
  const corps = { email: 'Keisha@Mail.com', liste: 'membres:site', firstName: ' Keisha ', lastName: 'B', phone: '+447123456789' };
  assert.equal((await envoi(corps)).statusCode, 200);
  assert.equal((await envoi(corps)).statusCode, 200);
  const lignes = base.tables.app_settings.filter(x => x.key.startsWith('site:liste:')); /* la cloche de l'Admin a sa propre ligne */
  assert.equal(lignes.length, 1);
  assert.match(lignes[0].key, /^site:liste:membres:site:[0-9a-f]{16}$/);
  const v = JSON.parse(lignes[0].value);
  assert.deepEqual({ email: v.email, liste: v.liste, prenom: v.prenom, nom: v.nom, tel: v.tel }, { email: 'keisha@mail.com', liste: 'membres:site', prenom: 'Keisha', nom: 'B', tel: '+447123456789' });
});

test('sign-up : prénom, nom ou téléphone manquant ou faux → 400, rien d’écrit', async () => {
  const base = fausseBase({ app_settings: [] }, { reel: true });
  utiliserBase(base);
  const bon = { email: 'a@b.co', liste: 'membres:site', firstName: 'A', lastName: 'B', phone: '+33612345678' };
  for (const faux of [{ firstName: '' }, { lastName: '' }, { phone: '0612' }, { phone: '+33 6 12' }, { firstName: 'x'.repeat(81) }]) {
    assert.equal((await envoi({ ...bon, ...faux })).statusCode, 400, JSON.stringify(faux));
  }
  assert.equal((await envoi({ ...bon, liste: 'membres:autre' })).statusCode, 400);
  assert.equal(base.tables.app_settings.length, 0);
});
