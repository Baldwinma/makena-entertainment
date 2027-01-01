// Ventes › Envois automatiques : l'interrupteur des envois déjà en place est celui de Réglages › E-mails ; coupé, rien ne part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase } from './aide-fonctions.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';
const require = createRequire(import.meta.url);
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com' });
const mails = require('../netlify/functions/lib/emails-site.js');
const ANCIENS = ['ouverture', 'ouverture_sejour', 'ouverture_rappel', 'attente', 'panier', 'groupe_rappel', 'fp_rappel', 'soiree_veille', 'soiree_jour', 'soiree_lendemain'];
const appel = (base, o = {}) => traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site' + (o.query || ''), { method: o.corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea'), 'content-type': 'application/json' }, body: o.corps && JSON.stringify(o.corps) }), { base, purger: async () => true });

test('chaque envoi : allumé au départ, son interrupteur existe dans Réglages › E-mails et s’enregistre seul', async () => {
  const base = baseMemoire(); let r = await (await appel(base, { query: '?action=reglage&nom=emails' })).json();
  for (const k of ANCIENS) {
    assert.equal(r.contenu[k].actif, true, k);
    const champ = r.schema.find(c => c.cle === k); assert.ok(champ.champs.some(c => c.cle === 'actif' && c.type === 'booleen'), k);
    const avant = r.contenu, e = await appel(base, { corps: { langue: 'en', action: 'reglage', nom: 'emails', contenu: { ...avant, [k]: { ...avant[k], actif: false } }, version: r.version } });
    assert.equal(e.status, 200, k + ' ' + await e.clone().text());
    r = await (await appel(base, { query: '?action=reglage&nom=emails' })).json();
    assert.deepEqual(r.contenu, { ...avant, [k]: { ...avant[k], actif: false } }, k + ' : le reste ne bouge pas');
  }
});
const coupe = async (cle, f) => { const vrai = mails.emails, charge = mails.chargerEmails; mails.emails = () => ({ ...vrai(), [cle]: { ...vrai()[cle], actif: false } }); mails.chargerEmails = async () => true; try { return await f(); } finally { mails.emails = vrai; mails.chargerEmails = charge; } };

test('panier coupé : aucune relance', async () => {
  const { relancerPanier } = require('../netlify/functions/lib/relance-panier.js'), partis = [];
  const s = { id: 'cs', mode: 'payment', created: 1765000000, consent: { promotions: 'opt_in' }, customer_details: { email: 'ana@x.co' }, metadata: {} };
  await coupe('panier', async () => assert.equal(await relancerPanier(fausseBase({ event_orders: [] }), s, async m => partis.push(m)), false)); assert.equal(partis.length, 0);
});
test('liste d’attente coupée : rien ne part et personne n’est noté prévenu', async () => {
  const { traiterAttente } = require('../netlify/functions/attente-alerte.js'), partis = [];
  const b = fausseBase({ app_settings: [{ key: 'site:liste:attente:pt27_welcome_party:ana', value: JSON.stringify({ email: 'ana@x.co' }) }] }, { reel: true });
  await coupe('attente', () => traiterAttente(b, { charger: async () => true, envoyer: async m => partis.push(m), dispo: async () => ({ soldOut: false, activeTier: { id: 't' } }), liens: async () => new Map(), noms: async () => new Map(), fiches: async () => ({}), maintenant: new Date('2026-12-16T12:00:00Z') }));
  assert.equal(partis.length, 0); assert.equal(JSON.parse(b.tables.app_settings[0].value).alerte, undefined);
});
test('rappel de groupe coupé : rien ne part et le rappel n’est pas noté fait', async () => {
  const { traiterGroupes } = require('../netlify/functions/groupes-echeances.js'), groupes = require('../netlify/functions/lib/groupes.js'), partis = [];
  const g = { id: 'a1b2c3d4e5f6', ticketId: 'dc_welcome_party', tierId: 't1', montant: 2000, devise: 'usd', nomSoiree: 'Welcome Party', cree: '2026-06-01T10:00:00.000Z', expire: '2026-06-03T10:00:00.000Z', rappel: false, clos: false, parts: [{ nom: 'Lea', email: 'lea@x.co', t: 'tokLea0000000000' }, { nom: 'Sam', email: 'sam@x.co', t: 'tokSam0000000000' }] };
  const b = fausseBase({ app_settings: [{ key: groupes.PREFIXE + g.id, value: JSON.stringify(g) }], event_ticket_reservations: [0, 1].map(k => ({ id: 'r' + k, stripe_session_id: `grp_${g.id}_${k}`, status: k ? 'pending' : 'paid', expires_at: g.expire, quantity: 1 })) }, { reel: true });
  const lancer = () => traiterGroupes(b, { envoyer: async m => partis.push(m), maintenant: new Date('2026-06-02T10:30:00Z') });
  await coupe('groupe_rappel', lancer); assert.equal(partis.length, 0); assert.equal(JSON.parse(b.tables.app_settings[0].value).rappel, false);
  await lancer(); assert.equal(partis.length, 1, 'rallumé : le rappel part');
});
