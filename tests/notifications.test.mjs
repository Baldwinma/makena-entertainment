// Notifications à l'équipe : chaque adresse choisit ce qu'elle reçoit (Admin › Réglages › Règles › Qui reçoit quoi).
import './horloge.mjs';
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const emails = require('../netlify/functions/lib/emails-site.js');
const { prevenirVente } = require('../netlify/functions/lib/notif-vente.js');

afterEach(() => emails.oublierEmails());
const LISTE = [{ email: ' Chef@x.co ', ventes: true, problemes: true }, { email: 'chef@x.co', ventes: true }, { email: 'aide@x.co', ventes: true, messages: true }, { email: '', ventes: true }];
const LIGNES = [
  { description: 'Welcome <Party>', quantity: 2, price: { product: { metadata: { ticket_id: 'pt27_welcome_party', tier_name: 'Early' } } } },
  { description: 'Processing Fee', quantity: 1, price: { product: { metadata: {} } } },
];
const SESSION = { id: 'cs_1', amount_total: 5250, currency: 'eur', customer_details: { name: 'Ana Silva', email: 'ana@client.co' }, metadata: {} };
const deps = envois => ({ charger: async () => {}, envoyer: async m => { envois.push(m); } });

test('chaque notification va aux adresses cochées, sans doublon ; personne de coché : adresse de secours, sauf pour les ventes', () => {
  emails.appliquerEmails({ notifications: LISTE, candidature: { destinataire: 'cand@x.co' } });
  assert.deepEqual(emails.destinataires('ventes'), ['chef@x.co', 'aide@x.co']);
  assert.deepEqual(emails.destinataires('problemes'), ['chef@x.co']);
  assert.deepEqual(emails.destinataires('messages'), ['aide@x.co']);
  assert.deepEqual(emails.destinataires('candidatures'), ['cand@x.co']);
  emails.oublierEmails();
  assert.deepEqual(emails.destinataires('ventes'), []);
  assert.deepEqual(emails.destinataires('problemes'), [emails.DEFAUTS_EMAILS.messages.destinataire]);
});

test('vente de billets : un e-mail avec billets, montant et lien Admin ; jamais l’e-mail du client', async () => {
  emails.appliquerEmails({ notifications: LISTE });
  const envois = []; await prevenirVente(SESSION, LIGNES, deps(envois));
  assert.equal(envois.length, 1);
  const [m] = envois;
  assert.deepEqual(m.to, ['chef@x.co', 'aide@x.co']);
  assert.match(m.subject, /Nouvelle vente.*52,50/);
  assert.match(m.html, /Welcome &lt;Party&gt;/); assert.match(m.html, /Early/); assert.match(m.html, /Ana Silva/); assert.match(m.html, /\/admin#\/ventes/);
  assert.doesNotMatch(m.html, /ana@client\.co|Processing Fee/);
  assert.equal(m.cle, 'vente-cs_1', 'Stripe renvoie l’événement : Resend n’envoie qu’une fois');
});

test('séjour : acompte et solde nommés ; commande offerte dite gratuite', async () => {
  emails.appliquerEmails({ notifications: LISTE });
  const envois = [], d = deps(envois), trip = { ...SESSION, metadata: { booking_type: 'trip', booking_ref: 'AS2027-1', payment_type: 'deposit' } };
  await prevenirVente(trip, [{ description: 'Deposit', quantity: 2, price: { product: { metadata: {} } } }], d);
  await prevenirVente({ ...trip, metadata: { booking_type: 'trip_balance', booking_ref: 'AS2027-1' } }, [], d);
  await prevenirVente({ ...SESSION, amount_total: 0 }, LIGNES, d);
  assert.match(envois[0].html, /AS2027-1/); assert.match(envois[0].html, /acompte/i);
  assert.match(envois[1].subject, /solde/i);
  assert.match(envois[2].subject, /offert/i);
});

test('personne à prévenir : rien ne part ; envoi en panne : le paiement continue', async () => {
  const envois = []; await prevenirVente(SESSION, LIGNES, deps(envois)); assert.equal(envois.length, 0);
  emails.appliquerEmails({ notifications: LISTE });
  const e = console.error; console.error = () => {};
  try { await prevenirVente(SESSION, LIGNES, { charger: async () => {}, envoyer: async () => { throw new Error('panne'); } }); await prevenirVente(null, null); } finally { console.error = e; }
});

test('le webhook prévient pour les billets, les séjours et les soldes', () => {
  assert.equal(readFileSync('netlify/functions/stripe-webhook.js', 'utf8').match(/await prevenirVente\(/g)?.length, 3);
});
