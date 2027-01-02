// Ce qui est promis arrive : soirée offerte (réglage changé, remboursement), lien d'ami d'un groupe, rappel d'une soirée reportée.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test', STRIPE_SECRET_KEY: 'sk', TICKET_FROM_EMAIL: 'f@x.test', SITE_URL: 'https://x.test', RESEND_API_KEY: 'r', SUPABASE_URL: 'https://b.test', SUPABASE_SERVICE_ROLE_KEY: 'c' });
let paiement;
fauxModule('stripe', function () { return { checkout: { sessions: { create: async p => { paiement = p; return { id: 'cs_1', url: 'u' }; } } } }; });
globalThis.fetch = async () => new Response('{}');
const inv = require('../netlify/functions/lib/invitations.js');
const lea = inv.codeDe('lea@ex.com');
const regle = seuil => JSON.stringify({ actif: true, seuil });
const invitations = seuil => {
  const b = fausseBase({ app_settings: [{ key: inv.CLE, value: regle(seuil) }, { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@ex.com', nom: 'Lea' }) }] }, { reel: true });
  let n = 0;
  return {
    b, changer: s => { b.tables.app_settings.find(l => l.key === inv.CLE).value = regle(s); },
    /** Un ami achète q soirées → clés et sujets des e-mails partis. */
    achat: async (q = 1) => {
      const mails = [], id = 'cs_' + ++n;
      await inv.apresPaiement(b, { id, metadata: { invit: lea }, customer_details: { email: `a${n}@ex.com`, name: 'A' } }, q, { envoyer: async m => { mails.push(m); } });
      return { id, mails, cadeaux: mails.filter(m => m.cle.startsWith('invit-cadeau-')).length };
    },
  };
};

test('soirée offerte : seuil relevé de 2 à 4, les soirées déjà récompensées ne comptent plus et le cadeau suivant arrive bien', async () => {
  const x = invitations(2);
  for (let i = 0; i < 4; i++) await x.achat();
  x.changer(4);
  assert.equal((await inv.pourCommande(x.b, 'lea@ex.com')).faites, 0);
  for (let i = 0; i < 3; i++) assert.equal((await x.achat()).cadeaux, 0);
  assert.equal((await inv.pourCommande(x.b, 'lea@ex.com')).faites, 3);
  const r = await x.achat();
  assert.equal(r.cadeaux, 1); assert.ok(r.mails[0].html.includes(inv.cadeauDe(lea, 3)));
  assert.ok(await inv.trouverCadeau(x.b, inv.cadeauDe(lea, 3)));
});

test('soirée offerte : seuil baissé de 4 à 2, une vente ne déclenche pas plusieurs codes', async () => {
  const x = invitations(4);
  for (let i = 0; i < 8; i++) await x.achat();
  x.changer(2);
  const r = await x.achat();
  assert.equal(r.cadeaux, 0); assert.match(r.mails[0].subject, /1/);
  assert.equal(await inv.trouverCadeau(x.b, inv.cadeauDe(lea, 3)), null);
  assert.equal((await x.achat()).cadeaux, 1);
});

test('soirée offerte : ami remboursé puis nouvelles ventes, la marraine est prévenue que son code marche à nouveau', async () => {
  const x = invitations(4), { id } = await x.achat(4), code = inv.cadeauDe(lea, 1);
  await inv.retirerVente(x.b, id);
  assert.equal(await inv.trouverCadeau(x.b, code), null);
  for (let i = 0; i < 3; i++) assert.equal((await x.achat()).cadeaux, 0);
  const r = await x.achat();
  assert.equal(r.cadeaux, 1); assert.ok(r.mails[0].html.includes(code));
  assert.ok(await inv.trouverCadeau(x.b, code));
});

test('soirée offerte déjà utilisée puis ami remboursé : pas d’e-mail pour un code qui ne marche plus', async () => {
  const x = invitations(4), { id } = await x.achat(4), code = inv.cadeauDe(lea, 1);
  x.b.tables.app_settings.push({ key: `site:promo-usage:${code}:cs_lea`, value: '{}' });
  await inv.retirerVente(x.b, id);
  let cadeaux = 0; for (let i = 0; i < 4; i++) cadeaux += (await x.achat()).cadeaux;
  assert.equal(cadeaux, 0);
  cadeaux = 0; for (let i = 0; i < 4; i++) cadeaux += (await x.achat()).cadeaux;
  assert.equal(cadeaux, 1);
});

test('groupe : le lien d’ami suit jusqu’au paiement de chaque part ; code mal formé ignoré', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T12:00:00Z') });
  try {
    const b = fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], event_orders: [], app_settings: [] }, { reel: true }); utiliserBase(b);
    const poster = (f, x) => require('../netlify/functions/' + f).handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(x) });
    for (const [invit, attendu] of [[lea, lea], ['<x>', undefined]]) {
      const c = await poster('groupe-creer.js', { ticketId: 'dc_welcome_party', invit, organisateur: { nom: 'Ana', email: `ana${invit.length}@ex.com` }, amis: [{ nom: 'Bob', email: 'bob@ex.com' }] });
      assert.equal(c.statusCode, 200, c.body);
      const l = new URL(JSON.parse(c.body).lien, 'https://x.test').searchParams;
      assert.equal((await poster('groupe-payer.js', { g: l.get('g'), t: l.get('t') })).statusCode, 200);
      assert.equal(paiement.metadata.invit, attendu);
    }
  } finally { mock.timers.reset(); }
});

test('soirée reportée : la veille et le jour J repartent pour la nouvelle date, une seule fois', async () => {
  const { traiterRappels } = require('../netlify/functions/rappels-soirees.js');
  const b = fausseBase({ app_settings: [], event_tickets: [{ ticket_code: 'M1', ticket_id: 'site_a', holder_email: 'z@ex.com', holder_name: 'Zoe', status: 'valid' }] }, { reel: true }); utiliserBase(b);
  const passer = async (jour, date) => {
    const r = await traiterRappels(b, { envoyer: async l => l.map(() => ({ ok: true })), definitions: async () => [{ id: 'site_a', name: 'Party', date, time: '10 PM', location: 'DC' }], liens: async () => new Map(), noms: async () => new Map(), fiches: async () => new Map(), charger: async () => true, maintenant: new Date(jour + 'T10:17:00Z') });
    return r.envoyes;
  };
  assert.equal(await passer('2027-06-04', 'June 5, 2027'), 1);
  assert.equal(await passer('2027-06-11', 'June 12, 2027'), 1);
  assert.equal(await passer('2027-06-11', 'June 12, 2027'), 0);
  assert.equal(await passer('2027-06-12', 'June 12, 2027'), 1);
  /* marque d'avant ce correctif, sans date : déjà envoyé */
  for (const l of b.tables.app_settings) l.value = JSON.stringify({ envoye: 'x' });
  assert.equal(await passer('2027-06-12', 'June 12, 2027'), 0);
});
