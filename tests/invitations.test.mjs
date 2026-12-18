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

const REGLE = (actif = true, seuil = 4, offertes) => ({ key: inv.CLE, value: JSON.stringify({ actif, seuil, ...(offertes ? { offertes } : {}) }) });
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
  const base3 = o => { const { actif, seuil, offertes } = inv.normaliser(o); return { actif, seuil, offertes }; };
  assert.deepEqual(base3(null), { actif: false, seuil: 4, offertes: 1 });
  assert.deepEqual(base3({ actif: true, seuil: 6, offertes: 2 }), { actif: true, seuil: 6, offertes: 2 });
  assert.deepEqual(base3({ actif: true, seuil: 0, offertes: 9 }), { actif: true, seuil: 4, offertes: 1 });
  assert.deepEqual(base3({ actif: true, seuil: 2.5, offertes: 1.5 }), { actif: true, seuil: 4, offertes: 1 });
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
  const envoyerTout = envoyer;
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', lea), 3, { envoyer: envoyerTout });
  assert.equal(mails.filter(m => m.cle.startsWith('invit-cadeau-')).length, 0, '3 soirées : pas encore');
  mails.length = 0;
  await inv.apresPaiement(b, session('cs_b', 'ines@exemple.com', lea), 1, { envoyer });
  assert.equal(mails.length, 1, '4 soirées : un cadeau (pas d’e-mail de progrès en plus)');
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
  assert.deepEqual(await inv.pourCommande(b, 'Ada@Example.com'), { code, seuil: 4, faites: 1, offertes: 1, ambassadeur: true }, 'palier passé : lien ambassadeur');
  const avant = base([REGLE(true, 4), { key: `${inv.PREFIXE_VENTE}${code}:cs_1`, value: JSON.stringify({ n: 3 }) }]);
  assert.equal((await inv.pourCommande(avant, 'ada@example.com')).ambassadeur, false, 'avant le premier palier : pas encore de lien ambassadeur');
  assert.equal(await inv.pourCommande(base([REGLE(true)]), ''), null);
});

test('admin : 6 soirées achetées = 2 offertes → le code gagné offre les 2 entrées les plus chères, l’e-mail le dit', async () => {
  const lea = inv.codeDe('lea@exemple.com');
  const b = base([REGLE(true, 6, 2), { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@exemple.com', nom: 'Léa' }) }]);
  const mails = [];
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', lea), 6, { envoyer: async m => { mails.push(m); } });
  assert.equal(mails.length, 1);
  assert.match(mails[0].subject + mails[0].html, /2 free nights/);
  const cadeau = inv.cadeauDe(lea, 1);
  const def = await inv.trouverCadeau(b, cadeau);
  assert.equal(def.valeur, 2);
  /* 2 entrées à 15 € (une ligne ×2) + 1 à 20 € → les 2 plus chères : 20 + 15 */
  const lignes = [{ id: 'a', montant: 3000, unite: 1500, pass: false }, { id: 'b', montant: 2000, unite: 2000, pass: false }];
  assert.deepEqual(promo.appliquerCode(def, lignes, { auj: '2027-01-01', usages: 0 }), { remise: 3500, eligible: 5000 });
  /* une seule entrée dans le panier : jamais plus que le panier */
  assert.deepEqual(promo.appliquerCode(def, [lignes[1]], { auj: '2027-01-01', usages: 0 }), { remise: 2000, eligible: 2000 });
  /* réglage changé ensuite : le code déjà gagné garde sa valeur */
  b.tables.app_settings.find(l => l.key === inv.CLE).value = JSON.stringify({ actif: true, seuil: 6, offertes: 1 });
  assert.equal((await inv.trouverCadeau(b, cadeau)).valeur, 2);
  assert.deepEqual(await inv.pourCommande(b, 'sam@exemple.com').then(r => r.offertes), 1);
});

/* AM7 : durée de validité et soirées concernées par le code gagné (Réglages › Invitations), figées au moment où il est gagné */
const LEA = () => inv.codeDe('lea@exemple.com');
const avecLea = (regle) => base([{ key: inv.CLE, value: JSON.stringify({ actif: true, seuil: 2, ...regle }) }, { key: inv.PREFIXE + LEA(), value: JSON.stringify({ email: 'lea@exemple.com', nom: 'Léa' }) }]);
const PAGES = [
  { key: 'site:index', value: JSON.stringify([{ id: 'portimao', modele: 'festival' }, { id: 'paris', modele: 'festival' }]) },
  { key: 'site:page:en:portimao', value: JSON.stringify({ evenements: [{ billet_id: 'pt_welcome' }, { billet_id: 'pt_closing' }] }) },
  { key: 'site:page:en:paris', value: JSON.stringify({ evenements: [{ billet_id: 'pa_night' }] }) },
];

test('réglages : validité 0 à 24 mois (0 = sans fin), portée tout par défaut ; destinations ou soirées choisies gardées', () => {
  const n = inv.normaliser({ actif: true });
  assert.equal(n.validite_mois, 0);
  assert.equal(n.portee, 'tout');
  assert.equal(inv.normaliser({ validite_mois: 6 }).validite_mois, 6);
  assert.equal(inv.normaliser({ validite_mois: 30 }).validite_mois, 0);
  assert.equal(inv.normaliser({ portee: 'nimporte' }).portee, 'tout');
  assert.deepEqual(inv.normaliser({ portee: 'billets', billets: ['pt_welcome', 'pt_closing'] }).billets, ['pt_welcome', 'pt_closing']);
  assert.equal(inv.normaliser({ portee: 'billets', billets: [] }).portee, 'tout', 'aucune soirée choisie : toutes');
});

test('validité 3 mois : le code gagné finit 3 mois après, refusé ensuite ; l’e-mail donne la date', async () => {
  const b = avecLea({ validite_mois: 3 });
  const mails = [];
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', LEA()), 2, { envoyer: async m => { mails.push(m); } });
  const def = await inv.trouverCadeau(b, inv.cadeauDe(LEA(), 1));
  const attendu = new Date(); attendu.setUTCMonth(attendu.getUTCMonth() + 3);
  assert.equal(def.fin, attendu.toISOString().slice(0, 10));
  assert.ok(mails[0].html.includes(def.fin), 'date de fin dans l’e-mail');
  const ligne = [{ id: 'x', montant: 2000, unite: 2000, pass: false }];
  assert.deepEqual(promo.appliquerCode(def, ligne, { auj: '2999-01-01', usages: 0 }), { erreur: 'expire' });
  assert.equal(promo.appliquerCode(def, ligne, { auj: new Date().toISOString().slice(0, 10), usages: 0 }).remise, 2000);
});

test('sans validité : pas de date de fin, l’e-mail n’en parle pas', async () => {
  const b = avecLea({});
  const mails = [];
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', LEA()), 2, { envoyer: async m => { mails.push(m); } });
  const def = await inv.trouverCadeau(b, inv.cadeauDe(LEA(), 1));
  assert.equal(def.fin, undefined);
  assert.equal(def.portee, 'tout');
  assert.doesNotMatch(mails[0].html, /Use it by/);
});

test('portée « destination de l’ami » : le code ne vaut que sur la destination des soirées achetées par l’ami', async () => {
  const b = avecLea({ portee: 'destination_ami' });
  b.tables.app_settings.push(...PAGES);
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', LEA()), 2, { envoyer: async () => {}, billets: ['pt_welcome', 'pt_closing'] });
  const def = await inv.trouverCadeau(b, inv.cadeauDe(LEA(), 1));
  assert.equal(def.portee, 'destinations');
  assert.deepEqual(def.destinations, ['portimao']);
  const destDe = await promo.destinationsDesBillets(b);
  assert.deepEqual(promo.appliquerCode(def, [{ id: 'pa_night', montant: 2000, unite: 2000, pass: false }], { auj: '2027-01-01', destDe, usages: 0 }), { erreur: 'hors_portee' });
  assert.equal(promo.appliquerCode(def, [{ id: 'pt_closing', montant: 2000, unite: 2000, pass: false }], { auj: '2027-01-01', destDe, usages: 0 }).remise, 2000);
});

test('portée « destination de l’ami » sans destination connue : le code vaut partout', async () => {
  const b = avecLea({ portee: 'destination_ami' });
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', LEA()), 2, { envoyer: async () => {}, billets: ['inconnu'] });
  assert.equal((await inv.trouverCadeau(b, inv.cadeauDe(LEA(), 1))).portee, 'tout');
});

test('portée « soirées choisies » : figée sur le code gagné, même si le réglage change ensuite', async () => {
  const b = avecLea({ portee: 'billets', billets: ['pt_closing'] });
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', LEA()), 2, { envoyer: async () => {} });
  b.tables.app_settings.find(l => l.key === inv.CLE).value = JSON.stringify({ actif: true, seuil: 2 });
  const def = await inv.trouverCadeau(b, inv.cadeauDe(LEA(), 1));
  assert.equal(def.portee, 'billets');
  assert.deepEqual(def.billets, ['pt_closing']);
  assert.deepEqual(promo.appliquerCode(def, [{ id: 'pt_welcome', montant: 2000, unite: 2000, pass: false }], { auj: '2027-01-01', usages: 0 }), { erreur: 'hors_portee' });
});

test('portée « destinations choisies » : le code ne vaut que sur ces destinations', async () => {
  const b = avecLea({ portee: 'destinations', destinations: ['paris'] });
  b.tables.app_settings.push(...PAGES);
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', LEA()), 2, { envoyer: async () => {}, billets: ['pt_welcome'] });
  const def = await inv.trouverCadeau(b, inv.cadeauDe(LEA(), 1));
  assert.deepEqual([def.portee, def.destinations], ['destinations', ['paris']]);
});

/* AM6 : « Become an ambassador » sur la confirmation et dans l'e-mail du cadeau (Réglages › Invitations, actif par défaut) */
test('devenir ambassadeur : proposé une fois le premier palier atteint (confirmation + e-mail), coupé dans les réglages → absent', async () => {
  assert.equal(inv.normaliser({}).ambassadeur, true);
  assert.equal(inv.normaliser({ ambassadeur: false }).ambassadeur, false);
  for (const ambassadeur of [true, false]) {
    const b = avecLea({ ambassadeur });
    const mails = [];
    await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', LEA()), 2, { envoyer: async m => { mails.push(m); }, base: 'https://makenaevents.com' });
    assert.equal(/https:\/\/makenaevents\.com\/ambassador/.test(mails[0].html), ambassadeur, 'lien ambassadeur dans l’e-mail');
    assert.equal((await inv.pourCommande(b, 'lea@exemple.com')).ambassadeur, ambassadeur);
  }
});

test('bilan des liens : nom du parrain, soirées et codes gagnés, du plus actif au moins actif', async () => {
  const b = avecLea({});
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', LEA()), 3, { envoyer: async () => {} });
  const l = await inv.bilan(b);
  assert.equal(l.length, 1);
  assert.deepEqual([l[0].code, l[0].nom, l[0].soirees, l[0].cadeaux], [LEA(), 'Léa', 3, 1]);
});

test('progrès : un ami réserve 1 soirée → e-mail « 1 sur 4 » à la marraine avec son lien ; rejoué → pas de second e-mail', async () => {
  const lea = inv.codeDe('lea@exemple.com');
  const b = base([REGLE(), { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@exemple.com', nom: 'Léa' }) }]);
  const mails = [];
  const envoyer = async m => { mails.push(m); };
  const s = session('cs_a', 'sam@exemple.com', lea);
  await inv.apresPaiement(b, s, 1, { envoyer, base: 'https://makenaevents.com' });
  assert.equal(mails.length, 1);
  const m = mails[0];
  assert.equal(m.to, 'lea@exemple.com');
  assert.equal(m.cle, 'invit-progres-cs_a');
  assert.match(m.subject, /1 of 4/);
  assert.ok(m.html.includes('Léa'));
  assert.ok(m.html.includes('https://makenaevents.com/?i=' + lea), 'lien à repartager');
  assert.match(m.html, /3 more/);
  await inv.apresPaiement(b, s, 1, { envoyer, base: 'https://makenaevents.com' });
  assert.equal(mails.length, 1, 'webhook rejoué : rien de plus');
  await inv.apresPaiement(b, session('cs_b', 'ines@exemple.com', lea), 2, { envoyer, base: 'https://makenaevents.com' });
  assert.equal(mails.length, 2);
  assert.match(mails[1].subject, /3 of 4/);
});

test('progrès : après un cadeau, le compte repart (5 soirées → « 1 sur 4 » vers le prochain)', async () => {
  const lea = inv.codeDe('lea@exemple.com');
  const b = base([REGLE(), { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@exemple.com' }) }]);
  const mails = [];
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', lea), 4, { envoyer: async m => { mails.push(m); } });
  assert.deepEqual(mails.map(m => m.cle.replace(/-[^-]+$/, '')), ['invit-cadeau-FREE']);
  await inv.apresPaiement(b, session('cs_b', 'ines@exemple.com', lea), 1, { envoyer: async m => { mails.push(m); } });
  assert.equal(mails.length, 2);
  assert.match(mails[1].subject, /1 of 4/);
});

test('progrès coupé dans Réglages › Invitations : seul le cadeau part', async () => {
  const lea = inv.codeDe('lea@exemple.com');
  const b = base([{ key: inv.CLE, value: JSON.stringify({ actif: true, seuil: 4, progres: false }) }, { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@exemple.com' }) }]);
  await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', lea), 2, { envoyer: async () => assert.fail('pas d’e-mail de progrès') });
  assert.equal(inv.normaliser({}).progres, true, 'allumé par défaut');
});

test('progrès : e-mail refusé → la vente reste comptée, erreur au journal, paiement jamais bloqué', async () => {
  const lea = inv.codeDe('lea@exemple.com');
  const b = base([REGLE(), { key: inv.PREFIXE + lea, value: JSON.stringify({ email: 'lea@exemple.com' }) }]);
  const err = console.error; const journal = []; console.error = (...a) => journal.push(a.join(' '));
  try { await inv.apresPaiement(b, session('cs_a', 'sam@exemple.com', lea), 1, { envoyer: async () => { throw new Error('Resend 500'); } }); }
  finally { console.error = err; }
  assert.equal(cles(b).filter(k => k.startsWith(inv.PREFIXE_VENTE)).length, 1);
  assert.ok(journal.some(l => l.includes('Resend 500')));
});
