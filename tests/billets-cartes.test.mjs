// Billets et prix : cartes par soirée (release en cours, jauge), archives (date passée), états.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finDe, estArchive, etatBillet } from '../assets/admin/billets-cartes-calc.js';

test('fin de vente lue dans la date du catalogue (jour simple, plage, ISO)', () => {
  assert.equal(finDe('June 5, 2027'), '2027-06-05');
  assert.equal(finDe('June 30 - July 7, 2026'), '2026-07-07');
  assert.equal(finDe('2027-09-12'), '2027-09-12');
  assert.equal(finDe('Sept 4, 2027'), '2027-09-04');
  assert.equal(finDe(''), '');
  assert.equal(finDe('TBA'), '');
});

test('archivé : date de fin passée ; sans date lisible, jamais archivé', () => {
  assert.equal(estArchive({ date: 'June 30 - July 7, 2026' }, '2026-12-15'), true);
  assert.equal(estArchive({ date: 'June 5, 2027' }, '2026-12-15'), false);
  assert.equal(estArchive({ date: 'TBA' }, '2026-12-15'), false);
  assert.equal(estArchive({ date: 'December 15, 2026' }, '2026-12-15'), false, 'le jour même reste à venir');
});

const T = (tiers, extra = {}) => ({ id: 'x', name: 'X', date: 'June 5, 2027', currency: 'eur', tiers, ...extra });
const tier = (id, prix, cap, vendues, o = {}) => ({ id, name: id, effectivePrice: prix, effectiveCapacity: cap, vendues, active: false, epuisee: false, ...o });

test('release en cours : celle marquée active, rang, prix, part vendue arrondie', () => {
  const e = etatBillet(T([tier('a', 1500, 20, 20, { epuisee: true }), tier('b', 2000, 30, 11, { active: true }), tier('c', 2500, 80, 0)]), '2026-12-15');
  assert.equal(e.statut, 'vente');
  assert.deepEqual([e.rang, e.total, e.release.id, e.prix, e.pct], [2, 3, 'b', 2000, 37]);
});

test('épuisé : aucune release active et toutes épuisées ; archivé prime ; sans ventes connues : release 1, pas de jauge', () => {
  assert.equal(etatBillet(T([tier('a', 1500, 20, 20, { epuisee: true })], { enVente: false }), '2026-12-15').statut, 'epuise');
  assert.equal(etatBillet(T([tier('a', 1500, 20, 3, { active: true })], { date: 'June 5, 2025' }), '2026-12-15').statut, 'archive');
  const s = etatBillet(T([tier('a', 1500, 20, undefined), tier('b', 2000, null, undefined)]), '2026-12-15');
  assert.deepEqual([s.statut, s.rang, s.prix, s.pct], ['vente', 1, 1500, null]);
  const illimite = etatBillet(T([tier('a', 1500, null, 4, { active: true })]), '2026-12-15');
  assert.equal(illimite.pct, null, 'places illimitées : pas de jauge');
});
