// Paiement groupé, fonction planifiée (chaque heure) : rappel 24 h avant le délai aux personnes qui n'ont pas payé,
// puis au délai bilan à l'organisateur. Les parts payées gardent leur billet, les autres places sont remises en vente
// (leur réservation expire) : aucun remboursement, l'argent encaissé reste encaissé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com' });
const groupes = require('../netlify/functions/lib/groupes.js');
const { traiterGroupes } = require('../netlify/functions/groupes-echeances.js');

const G = { id: 'a1b2c3d4e5f6', ticketId: 'dc_welcome_party', tierId: 'tier_1', tierName: 'Tier 1', montant: 2000, devise: 'usd', nomSoiree: 'Welcome Party', packageEvents: [],
  cree: '2026-06-01T10:00:00.000Z', expire: '2026-06-03T10:00:00.000Z', rappel: false, clos: false,
  parts: [{ nom: 'Léa', email: 'lea@x.co', t: 'tokLea0000000000' }, { nom: 'Sam', email: 'sam@x.co', t: 'tokSam0000000000' }, { nom: 'Ines', email: 'ines@x.co', t: 'tokInes000000000' }] };
const resa = (k, status, expires_at = G.expire) => ({ id: 'r' + k, stripe_session_id: `grp_${G.id}_${k}`, status, expires_at, quantity: 1 });
const base = (g, resas) => fausseBase({ app_settings: [{ key: groupes.PREFIXE + g.id, value: JSON.stringify(g) }, { key: 'site:groupe-session:x_1', value: 'cs_1' }], event_ticket_reservations: resas }, { reel: true });
const lireG = b => JSON.parse(b.tables.app_settings[0].value);

test('24 h avant le délai : rappel aux seuls non-payés, une seule fois', async () => {
  const b = base(G, [resa(0, 'paid'), resa(1, 'pending'), resa(2, 'pending')]);
  const mails = [];
  const envoyer = async m => { mails.push(m); };
  await traiterGroupes(b, { envoyer, maintenant: new Date('2026-06-02T10:30:00Z') });
  assert.deepEqual(mails.map(m => m.to).sort(), ['ines@x.co', 'sam@x.co']);
  assert.ok(mails[0].html.includes('https://makenaevents.com/groupe?g=a1b2c3d4e5f6&amp;t=tok'));
  assert.ok(mails.every(m => /^groupe-rappel-a1b2c3d4e5f6-\d-\d+$/.test(m.cle)));
  assert.equal(lireG(b).rappel, true);
  await traiterGroupes(b, { envoyer, maintenant: new Date('2026-06-02T11:30:00Z') });
  assert.equal(mails.length, 2, 'pas de second rappel');
});

test('avant les 24 h : rien', async () => {
  const b = base(G, [resa(0, 'pending'), resa(1, 'pending'), resa(2, 'pending')]);
  const mails = [];
  await traiterGroupes(b, { envoyer: async m => { mails.push(m); }, maintenant: new Date('2026-06-01T20:00:00Z') });
  assert.equal(mails.length, 0);
  assert.equal(lireG(b).rappel, false);
});

test('délai passé : bilan à l’organisateur (2 sur 3), groupe clos, aucune réservation payée touchée', async () => {
  const b = base({ ...G, rappel: true }, [resa(0, 'paid'), resa(1, 'paid'), resa(2, 'pending')]);
  const mails = [];
  await traiterGroupes(b, { envoyer: async m => { mails.push(m); }, maintenant: new Date('2026-06-03T11:00:00Z') });
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'lea@x.co');
  assert.match(mails[0].subject, /Welcome Party/);
  assert.ok(mails[0].html.includes('2 of 3'));
  assert.ok(mails[0].html.includes('Ines'), 'la liste dit qui n’a pas payé');
  assert.equal(mails[0].cle, 'groupe-fin-a1b2c3d4e5f6');
  assert.equal(lireG(b).clos, true);
  assert.deepEqual(b.tables.event_ticket_reservations.map(r => r.status), ['paid', 'paid', 'pending']);
  mails.length = 0;
  await traiterGroupes(b, { envoyer: async m => { mails.push(m); }, maintenant: new Date('2026-06-03T12:00:00Z') });
  assert.equal(mails.length, 0, 'bilan envoyé une seule fois');
});

test('délai passé mais un paiement Stripe encore ouvert : on attend avant le bilan', async () => {
  const b = base({ ...G, rappel: true }, [resa(0, 'paid'), resa(1, 'pending', '2026-06-03T10:20:00.000Z'), resa(2, 'pending')]);
  const mails = [];
  await traiterGroupes(b, { envoyer: async m => { mails.push(m); }, maintenant: new Date('2026-06-03T10:05:00Z') });
  assert.equal(mails.length, 0);
  assert.equal(lireG(b).clos, false);
});

test('e-mail refusé par Resend : le groupe n’est pas marqué, l’erreur remonte dans le bilan', async () => {
  const b = base(G, [resa(0, 'pending'), resa(1, 'pending'), resa(2, 'pending')]);
  const err = console.error; console.error = () => {};
  try {
    const r = await traiterGroupes(b, { envoyer: async () => { throw new Error('Resend 500'); }, maintenant: new Date('2026-06-02T10:30:00Z') });
    assert.equal(r.erreurs, 1);
  } finally { console.error = err; }
  assert.equal(lireG(b).rappel, false, 'nouvel essai à la prochaine heure');
});
