// Nouvelle page Ventes : calculs du tunnel, de la courbe par mesure, d'« À savoir », et achats de test retirés des chiffres.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { tunnel, serieMesure, savoir } from '../assets/admin/ventes-page-calc.js';
const req = createRequire(import.meta.url);

test('tunnel : passages, départs, plus grosse perte et largeur adoucie', () => {
  const t = tunnel([['visites', 1000], ['ajout', 100], ['paiement', 50], ['achat', 40]]);
  assert.deepEqual(t.etapes.map(e => [e.cle, e.n, e.partis, e.taux]), [['visites', 1000, 900, 10], ['ajout', 100, 50, 50], ['paiement', 50, 10, 80], ['achat', 40, null, null]]);
  assert.equal(t.fuite, 'visites');
  assert.equal(t.total, 4);
  assert.equal(t.etapes[0].large, 1);
  assert.ok(t.etapes[3].large > 0.15 && t.etapes[3].large < 0.25);
});
test('tunnel : rien compté, ou une étape plus grande que la précédente, ne casse rien', () => {
  const vide = tunnel([['visites', 0], ['ajout', 0], ['achat', 0]]);
  assert.equal(vide.fuite, ''); assert.equal(vide.total, null); assert.deepEqual(vide.etapes.map(e => e.large), [0, 0, 0]);
  const x = tunnel([['visites', 5], ['ajout', 8], ['achat', 1]]);
  assert.equal(x.etapes[0].partis, 0); assert.equal(x.fuite, 'ajout');
  assert.ok(x.etapes.every(e => e.large <= 1));
});
test('courbe : chaque mesure rangée dans les mêmes cases, panier = moyenne', () => {
  const cases = ['2026-12-01', '2026-12-08', '2026-12-15'];
  const l = [{ date: '2026-12-02T10:00:00Z', montant: 1000, quantite: 2 }, { date: '2026-12-08T01:00:00Z', montant: 3000, quantite: 1 }, { date: '2026-12-10', montant: 1000, quantite: 1 }, { date: '2026-11-01', montant: 9, quantite: 9 }];
  const v = m => serieMesure(m, cases, l, [{ jour: '2026-12-09', n: 7 }, { jour: '2026-12-20', n: 2 }]).map(p => p.valeur);
  assert.deepEqual(v('encaisse'), [1000, 4000, 0]);
  assert.deepEqual(v('billets'), [2, 2, 0]);
  assert.deepEqual(v('commandes'), [1, 2, 0]);
  assert.deepEqual(v('panier'), [1000, 2000, 0]);
  assert.deepEqual(v('visites'), [0, 7, 2]);
});
test('à savoir : fin de phase proche, paiements abandonnés, heure forte ; rien d’inventé sans données', () => {
  const lignes = [{ id: 'a', nom: 'Boat', releases: [{ nom: 'Early', vendus: 34, capacite: 40, etat: 'en_vente' }], enCours: { nom: 'Early', parJour: 2, joursRestants: 3 } }, { id: 'b', nom: 'Loin', releases: [{ nom: 'GA', vendus: 1, capacite: 90, etat: 'en_vente' }], enCours: { nom: 'GA', parJour: 0, joursRestants: null } }];
  const commandes = [13, 14, 14, 13, 20].map(h => ({ date: `2026-12-05T${h}:10:00Z` }));
  assert.deepEqual(savoir({ lignes, parcours: { paiement: 9, achat: 4 }, commandes, fuseau: 'UTC' }), [
    { cle: 'phase', id: 'a', nom: 'Boat', phase: 'Early', reste: 6, jours: 3 }, { cle: 'abandon', n: 5 }, { cle: 'heure', de: 12, a: 15, part: 80 }]);
  assert.deepEqual(savoir({ lignes: [], parcours: null, commandes: [], fuseau: 'UTC' }), []);
});
test('achats de test : retirés des commandes et des voyages, adresses jamais renvoyées', () => {
  const { sansTests } = req('../netlify/functions/admin-sales-summary.js');
  const r = sansTests({ commandes: [{ customer_email: 'Test@X.io ' }, { customer_email: 'ana@x.io' }, {}], reservations: [{ primary_email: 'test@x.io' }] }, 'test@x.io, autre@x.io');
  assert.equal(r.commandes.length, 2); assert.equal(r.reservations.length, 0); assert.equal(r.tests, 2);
  assert.equal(sansTests({ commandes: [{ customer_email: 'a@b.c' }], reservations: null }, undefined).tests, 0);
});
