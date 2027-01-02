// Paiement en plusieurs fois : règle par billet (2 à 5 fois, acompte en montant ou en %, rythme, dernière échéance
// avant la soirée, minimum par commande) et échéancier calculé pour une commande.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const fp = require('../netlify/functions/lib/paiement-fois.js');

const REGLE = { billet: 'pt27_pass_all', actif: true, fois: 3, acompte_type: 'montant', acompte: 50, rythme: 'mois', jours_avant: 30, relances: 3, min: 100 };
const art = (o = {}) => ({ ticketId: 'pt27_pass_all', quantite: 1, montant: 19900, date: '2027-06-05', ...o });

test('acompte en montant, 3 fois par mois, reste réparti, centimes en trop sur la dernière', () => {
  const p = fp.planCommande({ articles: [art()], total: 19900, config: { regles: [REGLE] }, aujourdhui: '2027-03-05' });
  assert.equal(p.fois, 3);
  assert.equal(p.acompte, 5000);
  assert.deepEqual(p.echeances, [{ date: '2027-04-05', montant: 7450 }, { date: '2027-05-05', montant: 7450 }]);
  const q = fp.planCommande({ articles: [art()], total: 19901, config: { regles: [REGLE] }, aujourdhui: '2027-03-05' });
  assert.deepEqual(q.echeances.map(e => e.montant), [7450, 7451]);
  assert.equal(q.acompte + q.echeances.reduce((s, e) => s + e.montant, 0), 19901);
});

test('5 fois est accepté ; acompte en % ; frais répartis au prorata ; toutes les 2 semaines', () => {
  const r = { ...REGLE, fois: 5, acompte_type: 'pourcentage', acompte: 20, rythme: 'deux_semaines' };
  const p = fp.planCommande({ articles: [art({ montant: 20000 })], total: 20650, config: { regles: [r] }, aujourdhui: '2027-01-01' });
  assert.equal(p.fois, 5);
  assert.equal(p.acompte, 4130);
  assert.deepEqual(p.echeances.map(e => e.date), ['2027-01-15', '2027-01-29', '2027-02-12', '2027-02-26']);
  assert.equal(p.acompte + p.echeances.reduce((s, e) => s + e.montant, 0), 20650);
});

test('pas assez de temps avant la soirée : moins d’échéances, puis plus de facilité du tout', () => {
  const p = fp.planCommande({ articles: [art()], total: 19900, config: { regles: [REGLE] }, aujourdhui: '2027-04-01' });
  assert.equal(p.fois, 2, 'dernière échéance au plus tard 30 jours avant le 5 juin');
  assert.deepEqual(p.echeances.map(e => e.date), ['2027-05-01']);
  assert.equal(fp.planCommande({ articles: [art()], total: 19900, config: { regles: [REGLE] }, aujourdhui: '2027-04-20' }), null);
});

test('refus : billet sans règle, règle coupée, sous le minimum, fin de mois gardée au dernier jour', () => {
  const c = { regles: [REGLE] };
  assert.equal(fp.planCommande({ articles: [art(), art({ ticketId: 'pt27_welcome' })], total: 30000, config: c, aujourdhui: '2027-01-01' }), null);
  assert.equal(fp.planCommande({ articles: [art()], total: 19900, config: { regles: [{ ...REGLE, actif: false }] }, aujourdhui: '2027-01-01' }), null);
  assert.equal(fp.planCommande({ articles: [art({ montant: 9000 })], total: 9000, config: c, aujourdhui: '2027-01-01' }), null);
  assert.equal(fp.planCommande({ articles: [art()], total: 19900, config: null, aujourdhui: '2027-01-01' }), null);
  assert.equal(fp.ajouterPeriode('2027-01-31', 'mois', 1), '2027-02-28');
});

test('plusieurs billets : le plus petit nombre de fois et la date limite la plus proche', () => {
  const c = { regles: [REGLE, { ...REGLE, billet: 'pt27_pass_5', fois: 2, jours_avant: 10 }] };
  const p = fp.planCommande({ articles: [art(), art({ ticketId: 'pt27_pass_5', montant: 11900, quantite: 1, date: '2027-06-01' })], total: 31800, config: c, aujourdhui: '2027-03-01' });
  assert.equal(p.fois, 2);
  assert.equal(p.acompte, 10000);
});

test('normaliser : valeurs hors bornes ramenées ou règle écartée', () => {
  const n = fp.normaliser({ regles: [{ ...REGLE, fois: 9 }, { billet: '', fois: 3 }, { ...REGLE, billet: 'x', acompte_type: 'pourcentage', acompte: 150 }] });
  assert.equal(n.regles.length, 2);
  assert.equal(n.regles[0].fois, 5);
  assert.equal(n.regles[1].acompte, 90);
});

test('échéancier compact pour Stripe (moins de 500 caractères avec 5 fois)', () => {
  const plan = { fois: 5, acompte: 4130, echeances: [1, 2, 3, 4].map(i => ({ date: '2027-0' + i + '-15', montant: 4130 })) };
  const s = fp.versMeta(plan, { relances: 3 });
  assert.ok(s.length < 500, String(s.length));
  assert.deepEqual(fp.depuisMeta(s).echeances.map(e => [e.date, e.montant, e.etat]), plan.echeances.map(e => [e.date, e.montant, 'a_payer']));
  assert.equal(fp.depuisMeta(s).relances, 3);
});

test('admin : le propriétaire enregistre les règles (2 à 5 fois) ; valeurs hors bornes refusées', async () => {
  process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
  const { traiter } = await import('../netlify/functions/lib/site/admin.mjs');
  const { baseMemoire } = await import('./aide-admin.mjs');
  const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
  const b = baseMemoire();
  const poster = regles => traiter(new Request('https://makenaevents.com/.netlify/functions/admin-site', {
    method: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('patron'), 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'reglage', nom: 'paiement_fois', contenu: { regles }, version: null }),
  }), { base: b, purger: async () => true }).then(async r => ({ statut: r.status, corps: await r.json() }));
  const r5 = { ...REGLE, fois: 5, emails: { confirmation: true, rappel: true, recu: true, echec: true } };
  const ok = await poster([r5]);
  assert.equal(ok.statut, 200, JSON.stringify(ok.corps));
  assert.equal(JSON.parse(b.m.get(fp.CLE).value).regles[0].fois, 5);
  for (const mauvais of [[{ ...r5, fois: 6 }], [{ ...r5, fois: 1 }], [{ ...r5, acompte_type: 'pourcentage', acompte: 95 }], [r5, r5], [{ ...r5, rythme: 'semaine' }]]) {
    assert.equal((await poster(mauvais)).statut, 400, JSON.stringify(mauvais));
  }
});

test('premier jour d’une date du catalogue (soirée ou période)', () => {
  assert.equal(fp.premierJour('June 5, 2027'), '2027-06-05');
  assert.equal(fp.premierJour('June 5 - June 13, 2027'), '2027-06-05');
  assert.equal(fp.premierJour('June 30 - July 7, 2026'), '2026-06-30');
  assert.equal(fp.premierJour('2027-06-05'), '2027-06-05');
  assert.equal(fp.premierJour('TBA'), '');
});

test('aperçu admin : même échéancier que le serveur', async () => {
  const { apercuFois } = await import('../assets/admin/billets-fois-calc.js');
  const cas = [[REGLE, 19900, '2027-03-05'], [{ ...REGLE, fois: 5, acompte_type: 'pourcentage', acompte: 20, rythme: 'deux_semaines' }, 20650, '2027-01-01'],
    [REGLE, 19900, '2027-04-01'], [REGLE, 19900, '2027-04-20'], [{ ...REGLE, min: 300 }, 19900, '2027-01-01']];
  for (const [r, total, auj] of cas) {
    const s = fp.planCommande({ articles: [art({ montant: total })], total, config: { regles: [r] }, aujourdhui: auj });
    const c = apercuFois({ regle: r, prix: total, date: '2027-06-05', aujourdhui: auj });
    assert.deepEqual(c && { fois: c.fois, acompte: c.acompte, echeances: c.echeances }, s && { fois: s.fois, acompte: s.acompte, echeances: s.echeances }, JSON.stringify([r, auj]));
  }
});
