// Billetterie : calculs de l'écran (état, places restantes, marches, changements en masse, identifiant d'un nouveau billet).
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculerMasse, lireBillet, marches, nouvelId, premierJour, prochain, resteDe } from '../assets/admin/billets-calc.js';

const T = (id, prix, cap, vendues, x = {}) => ({ id, name: 'Phase ' + id, effectivePrice: prix, effectiveCapacity: cap, vendues, active: false, epuisee: false, ...x });
const billet = (id, tiers, x = {}) => ({ id, name: id, date: 'June 5, 2099', currency: 'eur', enVente: true, fermee: false, tiers, ...x });
const lire = b => lireBillet(b, '2098-01-01');

test('premier jour d’une date du catalogue, période comprise', () => {
  assert.equal(premierJour('June 5 - June 13, 2027'), '2027-06-05');
  assert.equal(premierJour('September 3, 2026'), '2026-09-03');
  assert.equal(premierJour('2099-09-05'), '2099-09-05');
  assert.equal(premierJour('bientôt'), '');
});

test('états : en vente, bientôt plus cher, complet, pas ouvert, passé', () => {
  const vente = lire(billet('a', [T('1', 1500, 20, 20, { epuisee: true }), T('2', 2000, 100, 10, { active: true }), T('3', 2500, 80, 0)]));
  assert.deepEqual([vente.etat, vente.ici, vente.resteIci, vente.reste, vente.vendus], ['vente', 1, 90, 170, 30]);
  assert.equal(lire(billet('b', [T('1', 1500, 100, 95, { active: true }), T('2', 2000, 100, 0)])).etat, 'vite');
  assert.equal(lire(billet('c', [T('1', 1500, 100, 95, { active: true })])).etat, 'vente', 'dernière phase : le prix ne montera plus');
  const complet = lire(billet('d', [T('1', 1500, 10, 10, { epuisee: true })], { enVente: false }));
  assert.deepEqual([complet.etat, complet.reste], ['complet', 0]);
  const ferme = lire(billet('e', [T('1', 1500, 10, null)], { fermee: true, enVente: false }));
  assert.deepEqual([ferme.etat, ferme.reste, ferme.inconnu], ['ferme', 10, false], 'pas ouvert : toutes les places sont à vendre');
  assert.equal(lireBillet(billet('f', [T('1', 1500, 10, 2)]), '2100-01-01').etat, 'passe');
  assert.equal(lire(billet('g', [T('1', 1500, 10, undefined)])).inconnu, true, 'ventes illisibles : dites, jamais inventées');
});

test('sans limite : aucune place inventée ; prochain prix à monter = le moins de places', () => {
  const libre = lire(billet('a', [T('1', 1500, null, 40, { active: true })]));
  assert.deepEqual([libre.sansLimite, libre.reste, resteDe(libre.phases[0])], [true, 0, null]);
  const x = lire(billet('x', [T('1', 1500, 100, 95, { active: true }), T('2', 2000, 9, 0)])), y = lire(billet('y', [T('1', 1500, 100, 98, { active: true }), T('2', 2000, 9, 0)]));
  assert.equal(prochain([libre, x, y]).id, 'y');
});

test('marches : largeur = places, hauteur = prix, rempli = vendu', () => {
  const [a, b, c] = marches(lire(billet('a', [T('1', 1000, 25, 25, { epuisee: true }), T('2', 2000, 100, 50, { active: true }), T('3', 4000, null, 0)])).phases);
  assert.ok(a.l < b.l && b.l === c.l, 'sans limite : aussi large que la plus grande');
  assert.ok(a.h < b.h && b.h < c.h && c.h === 100);
  assert.deepEqual([a.p, b.p, c.p], [100, 50, 0]);
});

test('en masse : pourcentage au centime, phases épuisées à part, jamais sous les places vendues', () => {
  const b = [lire(billet('a', [T('1', 1999, 20, 20, { epuisee: true }), T('2', 2550, 100, 30, { active: true }), T('3', 3000, null, 0)]))];
  const m = x => calculerMasse(b, x)?.map(o => [o.phase.id, o.apres]);
  assert.deepEqual(m({ quoi: 'prix', mode: 'pct', valeur: '10' }), [['2', 2805], ['3', 3300]]);
  assert.deepEqual(m({ quoi: 'prix', mode: 'plus', phase: '*', valeur: '-2,50' }), [['1', 1749], ['2', 2300], ['3', 2750]]);
  assert.deepEqual(m({ quoi: 'prix', mode: 'plus', phase: 'Phase 3', valeur: '-99' }), [['3', 0]], 'jamais négatif');
  assert.deepEqual(m({ quoi: 'places', mode: 'plus', valeur: '-90' }), [['2', 30]], 'sans limite ignoré, vendues gardées');
  assert.deepEqual(m({ quoi: 'places', mode: 'fixer', valeur: '' }), [['2', null]], 'vide = sans limite');
  assert.equal(calculerMasse(b, { quoi: 'prix', mode: 'fixer', valeur: 'abc' }), null);
  assert.equal(calculerMasse(b, { quoi: 'prix', mode: 'fixer', valeur: '' }), null, 'prix vide : jamais gratuit par erreur');
  assert.deepEqual(calculerMasse(b, { quoi: 'prix', mode: 'fixer', phase: 'Phase 2', valeur: '30' })[0].corps, { ticketId: 'a', tierId: '2', priceCents: 3000, capacity: 100 });
});

test('identifiant d’un nouveau billet : lisible, valide, jamais déjà pris', () => {
  assert.equal(nouvelId('dc', 'Été & Brunch !', new Set()), 'site_dc_ete_brunch');
  assert.equal(nouvelId('dc', 'Brunch', new Set(['site_dc_brunch', 'site_dc_brunch_2'])), 'site_dc_brunch_3');
  assert.match(nouvelId('pt27', 'x'.repeat(200), new Set()), /^site_[a-z0-9_]{1,60}$/);
});
