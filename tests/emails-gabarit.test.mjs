// Nouvel habillage des e-mails (propriétaire, 2026-12-25) : bandeau, carte, bouton ; prénom seul, jamais « Guest » ;
// rappels justes pour une fête de jour ou sans heure ; textes et boutons réglables dans l'admin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com', RESEND_API_KEY: 're', TICKET_FROM_EMAIL: 'tickets@makenaevents.com', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const mails = require('../netlify/functions/lib/emails-site.js');
const billetMail = require('../netlify/functions/send-ticket-email.js');

async function envoi(f) {
  utiliserBase(fausseBase({ app_settings: [] }));
  const vrai = globalThis.fetch; const corps = [];
  globalThis.fetch = async (u, o) => { if (String(u).includes('api.resend.com')) corps.push(JSON.parse(o.body)); return new Response('{"id":"e1"}', { status: 200 }); };
  try { await f(); } finally { globalThis.fetch = vrai; }
  return corps[0];
}
const event = { headers: {} };
const habille = (html, quoi) => {
  assert.match(html, /images\/logo-mail(-blanc|-noir)?\.png/, quoi + ' : logo');
  assert.doesNotMatch(html, /#111827|font-family: ?Arial, ?sans-serif/, quoi + ' : ancien habillage');
  assert.doesNotMatch(html, /undefined|null|NaN|\{\w+\}/, quoi + ' : mot non rempli');
  for (const b of ['table', 'tr', 'td', 'div', 'a']) assert.equal((html.match(new RegExp(`<${b}[ >]`, 'g')) || []).length, (html.match(new RegExp(`</${b}>`, 'g')) || []).length, `${quoi} : <${b}> fermées`);
};
const T = { ticket_code: 'MK-A&B', event_name: 'Brunch & Day Party', event_date: 'June 6, 2027', event_time: '12 PM - 8 PM', ticket_tier_name: 'First Release', holder_name: 'Aïcha Diallo' };

test('billet : prénom dans la phrase, nom entier sur la carte, QR 200 px, bouton réglable', async () => {
  const m = await envoi(() => billetMail.sendTicketEmail({ event, ticket: T, to: 'a@b.c' }));
  habille(m.html, 'billet');
  assert.match(m.html, /Hey Aïcha,/); assert.match(m.html, /First Release · Aïcha Diallo/);
  assert.match(m.html, /ticket-qr\?ticket=MK-A%26B[^>]*width="200" height="200"/); assert.match(m.html, />MK-A&amp;B</);
  assert.ok(m.html.includes('>' + mails.DEFAUTS_EMAILS.billet.bouton + '</a>'));
  assert.equal(m.attachments.length, 1, 'QR joint pour les messageries sans images');
});

test('billet sans nom (ou « Guest ») : Hey there, jamais Guest', async () => {
  for (const holder_name of ['', 'Guest', null]) {
    const m = await envoi(() => billetMail.sendTicketEmail({ event, ticket: { ...T, holder_name }, to: 'a@b.c' }));
    assert.match(m.html, /Hey there,/); assert.doesNotMatch(m.html + m.subject, /Guest/); assert.match(m.html, /First Release</);
  }
});

test('pass : prénom seul, une carte et un bouton par billet, VIP en or', async () => {
  const vip = [1, 2].map(n => ({ ...T, ticket_code: `MKN-ABCDEFGHJK-V0${n}`, event_name: 'Soirée ' + n }));
  const m = await envoi(() => billetMail.sendBundleTicketEmail({ event, to: 'a@b.c', tickets: [...vip, { ...T, ticket_code: 'MKN-ZZZZZZZZZZ-E01' }] }));
  habille(m.html, 'pass');
  assert.match(m.html, /Hey Aïcha,/); assert.match(m.html, /#D4AF37/); assert.match(m.html, /#FF8A1F/);
  assert.equal((m.html.match(/width="200" height="200"/g) || []).length, m.attachments.length);
});

test('rappels : date et heure une seule fois, juste sans heure et pour une fête de jour', () => {
  const { corps } = require('../netlify/functions/rappels-soirees.js');
  const v = { event: 'Brunch', name: 'Ana', date: 'June 6, 2027', time: '12 PM - 8 PM', venue: '' };
  for (const cle of ['soiree_veille', 'soiree_jour']) for (const time of [v.time, '']) {
    const m = corps(mails.DEFAUTS_EMAILS[cle], { ...v, time }, 'https://makenaevents.com/portimao');
    habille(m.html, cle);
    assert.equal(m.html.split('June 6, 2027').length - 1, 1, cle + ' : date une fois');
    assert.doesNotMatch(m.subject + m.html, /night|starts at/i, cle);
  }
  const l = corps(mails.DEFAUTS_EMAILS.soiree_lendemain, { ...v, date: '', time: '' }, 'https://x.co/?a=1&n=5', n => 'https://x.co/?a=1&n=' + n);
  habille(l.html, 'lendemain'); assert.equal((l.html.match(/>★</g) || []).length, 5); assert.doesNotMatch(l.html, /rate the night/);
});

test('les autres e-mails prennent le même habillage', async () => {
  const ech = require('../netlify/functions/lib/echeances.js'), inv = require('../netlify/functions/lib/invitations.js'), gr = require('../netlify/functions/lib/groupes.js');
  const { message: retrouver } = require('../netlify/functions/retrouver-billets.js');
  const lien = 'https://makenaevents.com/x?a=1&b=2';
  const v = { event: 'Brunch', name: 'Ana', amount: '€20', date: 'June 1', n: 1, count: 3, retry: 'June 4', organizer: 'Léa', deadline: 'June 2', paid: 2, city: 'Paris', dates: 'June' };
  const plan = { acompte: 2000, echeances: [{ date: '2027-05-01', montant: 2000, etat: 'prevu' }] };
  for (const t of ['confirmation', 'rappel', 'recu', 'echec', 'annulation']) habille(ech.message(t, v, { plan, devise: 'EUR', bouton: t === 'echec' ? lien : '' }).html, 'fp_' + t);
  for (const t of ['groupe_orga', 'groupe_invite', 'groupe_rappel', 'groupe_fin', 'groupe_retire', 'groupe_annule', 'attente', 'ouverture', 'ouverture_sejour']) habille(gr.message(t, v, lien).html, t);
  habille(inv.messageCadeau({ nom: 'Ana', cadeau: 'FREE1', seuil: 4, lien, fin: '2027-05-01', ambassadeur: lien }).html, 'cadeau');
  habille(inv.messageProgres({ nom: 'Ana', faites: 1, seuil: 4, lien }).html, 'progres');
  habille(retrouver([{ ...T, nom: 'Brunch' }], 'https://makenaevents.com').html, 'retrouver');
});

test('textes par défaut : ni « photo ID », ni Guest ; billet et pass ont un bouton réglable', async () => {
  const { REGLAGES } = await import('../netlify/functions/lib/site/reglages.mjs');
  assert.doesNotMatch(JSON.stringify(mails.DEFAUTS_EMAILS), /photo ID|Guest|18\+/);
  for (const k of ['billet', 'pass']) assert.ok(REGLAGES.emails.schema.find(g => g.cle === k).champs.some(c => c.cle === 'bouton'), k);
});

test('séjours : confirmation, colocation, solde et relance dans le même habillage, noms échappés', async () => {
  const sejours = require('../netlify/functions/lib/trip-emails.js');
  const resa = { id: 1, trip_id: 'PC2026', booking_ref: 'MK-1', primary_first_name: 'Ana', primary_email: 'a@b.c', room_type: 'double', guest_count: 1, price_per_person: 79900, deposit_per_person: 20000 };
  const gens = [{ first_name: 'Ana', last_name: '<b>', email: 'a@b.c' }];
  const base = b => ({ from: () => ({ select() { return this; }, eq() { return this; }, single: async () => ({ data: b }), order: async () => ({ data: gens }) }) });
  const acompte = await envoi(() => sejours.sendTripConfirmationEmail(base(resa), 1));
  const coloc = await envoi(() => sejours.sendTripConfirmationEmail(base({ ...resa, needs_roommate: true }), 1));
  const solde = await envoi(() => sejours.sendBalanceConfirmationEmail(base(resa), 1));
  for (const [k, m] of Object.entries({ acompte, coloc, solde })) { habille(m.html, k); assert.match(m.html, />MK-1</, k); assert.match(m.html, /Ana &lt;b&gt;/, k); assert.doesNotMatch(m.html, /amp;amp;/, k); }
  assert.match(acompte.html, /non-refundable and non-transferable/); assert.match(coloc.html, /To be matched by Makena/);
  utiliserBase(fausseBase({ app_settings: [] }));
  habille((await sejours.messageRelance(resa)).html, 'relance');
});
