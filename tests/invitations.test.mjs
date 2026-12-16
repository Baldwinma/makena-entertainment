// Lien d'invitation : chaque acheteur a un lien personnel (?i=<code>). Quand ses amis achètent avec ce lien
// un nombre de soirées (réglage admin, 4 par défaut), il reçoit par e-mail un code « une soirée offerte ».
// Tout vit dans app_settings (pas de table) ; la fonction est coupée tant que l'admin ne l'a pas activée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test' });
const inv = require('../netlify/functions/lib/invitations.js');
const promo = require('../netlify/functions/lib/codes-promo.js');

const REGLE = (actif = true, seuil = 4) => ({ key: inv.CLE, value: JSON.stringify({ actif, seuil }) });
const session = (id, email, code, extra = {}) => ({ id, metadata: code ? { invit: code } : {}, customer_details: { email, name: 'Ami ' + id }, ...extra });

function base(lignes = []) { return fausseBase({ app_settings: [...lignes] }, { reel: true }); }
const cles = b => b.tables.app_settings.map(l => l.key);

test('code personnel : même e-mail → même code (casse ignorée), 8 caractères a-z0-9 ; e-mails différents → codes différents', () => {
  const a = inv.codeDe('Lea@Exemple.com'), b = inv.codeDe('lea@exemple.com '), c = inv.codeDe('sam@exemple.com');
  assert.match(a, /^[a-z0-9]{8}$/);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.equal(inv.codeDe(''), null);
});

test('réglages : coupé par défaut, seuil 4 ; seuil hors bornes ramené à 4', () => {
  assert.deepEqual(inv.normaliser(null), { actif: false, seuil: 4 });
  assert.deepEqual(inv.normaliser({ actif: true, seuil: 6 }), { actif: true, seuil: 6 });
  assert.deepEqual(inv.normaliser({ actif: true, seuil: 0 }), { actif: true, seuil: 4 });
  assert.deepEqual(inv.normaliser({ actif: true, seuil: 2.5 }), { actif: true, seuil: 4 });
});

test('fonction coupée : aucun lien enregistré, aucune vente comptée', async () => {
  const b = base([REGLE(false)]);
  const r = await inv.apresPaiement(b, session('cs_1', 'lea@exemple.com', null), 2, { envoyer: async () => assert.fail('pas d’e-mail') });
  assert.equal(r, null);
  assert.deepEqual(cles(b), [inv.CLE]);
});

test('acheteur : son lien est enregistré (code → e-mail), rejouer ne crée rien de plus', async () => {
  const b = base([REGLE()]);
  const s = session('cs_1', 'lea@exemple.com', null);
  const r = await inv.apresPaiement(b, s, 1, { envoyer: async () => {} });
  const code = inv.codeDe('lea@exemple.com');
  assert.equal(r.code, code);
  await inv.apresPaiement(b, s, 1, { envoyer: async () => {} });
  assert.deepEqual(cles(b).sort(), [inv.CLE, inv.PREFIXE + code].sort());
  assert.equal(JSON.parse(b.tables.app_settings.find(l => l.key === inv.PREFIXE + code).value).email, 'lea@exemple.com');
});

test('4 soirées achetées par des amis avec le lien → 1 code « soirée offerte » envoyé une seule fois à la marraine', async () => {
  const lea = inv.codeDe('lea@exemple.com');
  const b = base([REGLE(), { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@exemple.com', nom: 'Léa' }) }]);
  const mails = [];
  const envoyer = async m => { mails.push(m); };
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', lea), 3, { envoyer });
  assert.equal(mails.length, 0, '3 soirées : pas encore');
  await inv.apresPaiement(b, session('cs_b', 'ines@exemple.com', lea), 1, { envoyer });
  assert.equal(mails.length, 1, '4 soirées : un cadeau');
  assert.equal(mails[0].to, 'lea@exemple.com');
  const cadeau = inv.cadeauDe(lea, 1);
  assert.match(cadeau, /^FREE-[A-Z0-9]{6}$/);
  assert.ok(mails[0].html.includes(cadeau));
  /* webhook rejoué, page de succès rechargée : ni vente comptée deux fois ni second e-mail */
  await inv.apresPaiement(b, session('cs_b', 'ines@exemple.com', lea), 1, { envoyer });
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', lea), 3, { envoyer });
  assert.equal(mails.length, 1);
  assert.equal(cles(b).filter(k => k.startsWith(inv.PREFIXE_CADEAU)).length, 1);
});

test('8 soirées → 2 cadeaux ; seuil réglé à 2 dans l’admin → un cadeau toutes les 2 soirées', async () => {
  const lea = inv.codeDe('lea@exemple.com');
  const b = base([REGLE(true, 2), { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@exemple.com' }) }]);
  const mails = [];
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', lea), 5, { envoyer: async m => { mails.push(m); } });
  assert.equal(mails.length, 2);
  assert.notEqual(inv.cadeauDe(lea, 1), inv.cadeauDe(lea, 2));
});

test('acheter avec son propre lien ne compte pas', async () => {
  const lea = inv.codeDe('lea@exemple.com');
  const b = base([REGLE(), { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@exemple.com' }) }]);
  await inv.apresPaiement(b, session('cs_a', 'LEA@exemple.com', lea), 4, { envoyer: async () => assert.fail('pas de cadeau') });
  assert.equal(cles(b).filter(k => k.startsWith(inv.PREFIXE_VENTE)).length, 0);
});

test('code inconnu ou mal formé : ignoré sans erreur', async () => {
  const b = base([REGLE()]);
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', 'zzzzzzzz'), 4, { envoyer: async () => assert.fail() });
  await inv.apresPaiement(b, session('cs_b', 'sam@exemple.com', '<script>'), 4, { envoyer: async () => assert.fail() });
  assert.equal(cles(b).filter(k => k.startsWith(inv.PREFIXE_VENTE)).length, 0);
});

test('e-mail refusé : le cadeau reste noté (pas renvoyé en boucle), l’erreur est remontée au journal', async () => {
  const lea = inv.codeDe('lea@exemple.com');
  const b = base([REGLE(), { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@exemple.com' }) }]);
  const err = console.error; const journal = []; console.error = (...a) => journal.push(a.join(' '));
  try { await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', lea), 4, { envoyer: async () => { throw new Error('Resend 500'); } }); }
  finally { console.error = err; }
  assert.equal(cles(b).filter(k => k.startsWith(inv.PREFIXE_CADEAU)).length, 1);
  assert.ok(journal.some(l => l.includes('Resend 500')));
});

test('code cadeau au paiement : une soirée offerte (la plus chère des soirées du panier), jamais un pass, une seule fois', async () => {
  const lea = inv.codeDe('lea@exemple.com');
  const cadeau = inv.cadeauDe(lea, 1);
  const b = base([{ key: inv.PREFIXE_CADEAU + cadeau, value: JSON.stringify({ parrain: lea, email: 'lea@exemple.com', k: 1 }) }]);
  const def = await inv.trouverCadeau(b, cadeau.toLowerCase());
  assert.equal(def.code, cadeau);
  const lignes = [{ id: 'a', montant: 3000, unite: 1500, pass: false }, { id: 'b', montant: 2000, unite: 2000, pass: false }, { id: 'p', montant: 9000, unite: 9000, pass: true }];
  assert.deepEqual(promo.appliquerCode(def, lignes, { auj: '2027-01-01', usages: 0 }), { remise: 2000, eligible: 5000 });
  assert.deepEqual(promo.appliquerCode(def, [lignes[2]], { auj: '2027-01-01', usages: 0 }), { erreur: 'hors_portee' });
  assert.deepEqual(promo.appliquerCode(def, lignes, { auj: '2027-01-01', usages: 1 }), { erreur: 'epuise' });
  assert.equal(await inv.trouverCadeau(b, 'FREE-AAAAAA'), null);
  assert.equal(await inv.trouverCadeau(b, 'pas un code'), null);
});

test('progression pour la confirmation : coupé → null ; actif → code, seuil et soirées déjà comptées vers le prochain cadeau', async () => {
  assert.equal(await inv.pourCommande(base([REGLE(false)]), 'ada@example.com'), null);
  const code = inv.codeDe('ada@example.com');
  const b = base([REGLE(true, 4), { key: `${inv.PREFIXE_VENTE}${code}:cs_1`, value: JSON.stringify({ n: 3 }) }, { key: `${inv.PREFIXE_VENTE}${code}:cs_2`, value: JSON.stringify({ n: 2 }) }]);
  assert.deepEqual(await inv.pourCommande(b, 'Ada@Example.com'), { code, seuil: 4, faites: 1 });
  assert.equal(await inv.pourCommande(base([REGLE(true)]), ''), null);
});
