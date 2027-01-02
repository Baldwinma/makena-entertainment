// Ventes : calcul du tableau de bord (filtres, arbre destination > soirées, group trips, tableaux soirées et codes promo).
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableau, periode } from '../assets/admin/ventes-calc.js';

const D = {
  destinations: [{ id: 'portimao', nom: 'Portimão' }, { id: 'dc', nom: 'Washington D.C.' }],
  evenements: [
    { id: 'pt_welcome', nom: 'Welcome Party', date: '2027-06-05', destination: 'portimao', type: 'soiree', devise: 'eur', prix: [{ nom: 'Early', montant: 1500, capacite: 20 }, { nom: 'Second', montant: 2000, capacite: 30 }] },
    { id: 'pt_vip', nom: 'VIP Infinite', date: '2027-06-05', destination: 'portimao', type: 'pass', devise: 'eur', prix: [{ nom: 'VIP', montant: 30000, capacite: 10 }] },
    { id: 'dc_boat', nom: 'All White Boat', date: '2027-09-04', destination: 'dc', type: 'soiree', devise: 'usd', prix: [{ nom: 'GA', montant: 5000, capacite: null }] },
  ],
  commandes: [
    { id: 'c1', date: '2026-12-01T10:00:00Z', nom: 'Ana', email: 'ana@x.io', montant: 3000, devise: 'eur', quantite: 2, reelle: 2, evenement: 'pt_welcome', soiree: 'Welcome Party', code: 'ANA10', remise: 300 },
    { id: 'c2', date: '2026-12-05T10:00:00Z', nom: 'Bo', email: 'bo@x.io', montant: 30000, devise: 'eur', quantite: 1, reelle: 13, evenement: 'pt_vip', soiree: 'VIP Infinite', code: '', remise: 0 },
    { id: 'c3', date: '2026-12-10T10:00:00Z', nom: 'Cy', email: 'ANA@x.io', montant: 5000, devise: 'usd', quantite: 1, reelle: 1, evenement: 'dc_boat', soiree: 'All White Boat', code: 'ana10', remise: 500 },
  ],
  voyages: [
    { id: 'v1', ref: 'AS-1', sejour: 'AS2027', nomSejour: 'Afriskii 2027', nom: 'Dee', email: 'dee@x.io', date: '2026-12-07T10:00:00Z', personnes: 3, total: 90000, paye: 30000, devise: 'usd', statut: 'paye' },
    { id: 'v2', ref: 'AS-2', sejour: 'AS2027', nomSejour: 'Afriskii 2027', nom: 'Eve', email: 'eve@x.io', date: '2026-12-08T10:00:00Z', personnes: 2, total: 60000, paye: 0, devise: 'usd', statut: 'attente' },
  ],
  codes: [{ code: 'ANA10', ambassadeur: 'Ana Lima' }],
};

test('sans filtre : totaux par devise, billets vendus, quantité réelle (un pass = toutes ses entrées), acheteurs uniques', () => {
  const r = tableau(D, {});
  assert.deepEqual(r.totaux.encaisse, { eur: 33000, usd: 35000 }, 'billets + acomptes des voyages payés');
  assert.equal(r.totaux.commandes, 4, '3 commandes + 1 réservation payée');
  assert.equal(r.totaux.billets, 4);
  assert.equal(r.totaux.reelle, 16);
  assert.equal(r.totaux.acheteurs, 3, 'adresse comparée sans la casse');
});

test('arbre : destinations puis leurs soirées, et Group trips avec ses séjours', () => {
  const r = tableau(D, {});
  assert.deepEqual(r.arbre.map(n => [n.id, n.commandes]), [['portimao', 2], ['dc', 1], ['voyages', 1]]);
  const pt = r.arbre[0];
  assert.deepEqual(pt.enfants.map(e => [e.id, e.billets, e.reelle, e.encaisse.eur]), [['pt_vip', 1, 13, 30000], ['pt_welcome', 2, 2, 3000]], 'triées par encaissé');
  assert.deepEqual(r.arbre[2].enfants.map(e => [e.id, e.commandes, e.personnes, e.encaisse.usd, e.reste]), [['AS2027', 1, 3, 30000, 60000]], 'reste : réservations payées seulement, jamais une réservation abandonnée');
});

test('tableau des soirées : prix (du moins cher au plus cher), capacité, ventes, rangé par destination', () => {
  const r = tableau(D, {});
  const w = r.soirees.find(s => s.id === 'pt_welcome');
  assert.deepEqual([w.destination, w.prixMin, w.prixMax, w.capacite, w.billets, w.commandes, w.reelle], ['Portimão', 1500, 2000, 50, 2, 1, 2]);
  assert.equal(r.soirees.find(s => s.id === 'dc_boat').capacite, null, 'capacité illimitée');
  assert.deepEqual(r.soirees.map(s => s.id), ['pt_welcome', 'pt_vip', 'dc_boat'], 'destination, date, puis ordre du catalogue');
});

test('codes promo : regroupés sans la casse, ambassadeur, billets, quantité réelle, valeur et remise', () => {
  const r = tableau(D, {});
  assert.deepEqual(r.codes, [{ code: 'ANA10', ambassadeur: 'Ana Lima', commandes: 2, billets: 3, reelle: 3, encaisse: { eur: 3000, usd: 5000 }, remise: { eur: 300, usd: 500 } }]);
});

test('filtres : période, type, destination, soirée, recherche', () => {
  assert.equal(tableau(D, { du: '2026-12-04', au: '2026-12-09' }).totaux.commandes, 2, 'c2 + réservation v1');
  assert.equal(tableau(D, { type: 'voyage' }).commandes.length, 1);
  assert.deepEqual(tableau(D, { type: 'pass' }).commandes.map(c => c.id), ['c2']);
  assert.deepEqual(tableau(D, { destination: 'dc' }).commandes.map(c => c.id), ['c3']);
  assert.deepEqual(tableau(D, { evenement: 'pt_welcome' }).commandes.map(c => c.id), ['c1']);
  assert.deepEqual(tableau(D, { q: 'ana10' }).commandes.map(c => c.id).sort(), ['c1', 'c3'], 'par code aussi');
  const r = tableau(D, { destination: 'dc' });
  assert.deepEqual(r.arbre.map(n => n.id), ['dc'], 'l’arbre suit le filtre');
});

test('commandes : les plus récentes d’abord, réservations de voyage comprises', () => {
  assert.deepEqual(tableau(D, {}).commandes.map(c => c.id), ['c3', 'v1', 'c2', 'c1']);
});

test('ventes par jour : chaque jour de la période, devise principale', () => {
  const r = tableau(D, { du: '2026-12-01', au: '2026-12-03' });
  assert.deepEqual(r.parJour, [{ jour: '2026-12-01', valeur: 3000 }, { jour: '2026-12-02', valeur: 0 }, { jour: '2026-12-03', valeur: 0 }]);
  assert.equal(r.devise, 'eur');
  assert.equal(r.pas, 'jour');
});

test('longue période : par semaine (lundi) jusqu’à un an, par mois au-delà', () => {
  const s = tableau(D, { du: '2026-10-01', au: '2026-12-14' });
  assert.equal(s.pas, 'jour');
  const a = tableau(D, { du: '2026-01-01', au: '2026-12-14' });
  assert.equal(a.pas, 'semaine');
  assert.equal(a.devise, 'usd');
  assert.equal(a.parJour.find(x => x.jour === '2026-12-07').valeur, 35000, 'semaine du lundi 7 déc. (usd, devise principale)');
  const t = tableau(D, { du: '2024-01-01', au: '2026-12-14' });
  assert.equal(t.pas, 'mois');
  assert.equal(t.parJour.length, 36);
  assert.equal(t.parJour.find(x => x.jour === '2026-12-01').valeur, 35000, 'usd du mois');
});

test('période : semaine, mois, trimestre, année en cours (jusqu’à aujourd’hui) ou tout', () => {
  assert.deepEqual(periode('semaine', '2026-12-17'), { du: '2026-12-14', au: '2026-12-17' }, 'semaine du lundi');
  assert.deepEqual(periode('semaine', '2026-12-13'), { du: '2026-12-07', au: '2026-12-13' }, 'dimanche : semaine commencée lundi');
  assert.deepEqual(periode('mois', '2026-12-14'), { du: '2026-12-01', au: '2026-12-14' });
  assert.deepEqual(periode('trimestre', '2026-11-05'), { du: '2026-10-01', au: '2026-11-05' });
  assert.deepEqual(periode('annee', '2026-12-14'), { du: '2026-01-01', au: '2026-12-14' });
  assert.deepEqual(periode('7j', '2026-12-17'), { du: '2026-12-11', au: '2026-12-17' }, '7 derniers jours, aujourd’hui compris');
  assert.deepEqual(periode('30j', '2026-12-17'), { du: '2026-11-18', au: '2026-12-17' });
  assert.deepEqual(periode('tout', '2026-12-14'), { du: '', au: '' });
});

test('une seule devise choisie : tout est converti (taux pour 1 USD), totaux, arbre, codes, soirées et histogramme', () => {
  const taux = { usd: 1, eur: 0.8 };
  const u = tableau({ ...D, taux }, { devise: 'usd' });
  assert.equal(u.devise, 'usd');
  assert.deepEqual(u.totaux.encaisse, { usd: 33000 / 0.8 + 35000 });
  assert.deepEqual(Object.keys(u.arbre[0].encaisse), ['usd']);
  assert.equal(u.arbre[0].enfants[0].encaisse.usd, 37500);
  assert.deepEqual(u.codes[0].remise, { usd: 375 + 500 });
  assert.equal(u.soirees.find(s => s.id === 'pt_welcome').prixMin, 1875);
  assert.ok(u.soirees.every(s => s.devise === 'usd'));
  assert.ok(u.commandes.every(c => c.devise === 'usd'));
  assert.equal(u.parJour.reduce((s, j) => s + j.valeur, 0), 33000 / 0.8 + 35000, 'l’histogramme compte toutes les ventes');
  const e = tableau({ ...D, taux }, { devise: 'eur' });
  assert.deepEqual(e.totaux.encaisse, { eur: 33000 + 35000 * 0.8 });
  assert.equal(e.totaux.panier, Math.round((33000 + 35000 * 0.8) / 4));
});
