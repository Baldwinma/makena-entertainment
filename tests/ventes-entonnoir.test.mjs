// L'entonnoir de verre : la forme et les billets suivent les vrais nombres (aucun navigateur ici).
import './horloge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { parts, etages, niveau, billets, PAS } from '../assets/admin/ventes-entonnoir-calc.js';
import { refaire } from '../assets/admin/ventes-graphes.js';

test('parts : jamais plus qu’à l’étape d’avant, zéro sans visite', () => {
  assert.deepEqual(parts([1000, 200, 80, 20]), [1, .2, .08, .02]);
  assert.deepEqual(parts([10, 4, 6]), [1, .4, .4]);
  assert.deepEqual(parts([0, 0, 0, 0]), [0, 0, 0, 0]);
});
test('étages : toujours plus étroits en descendant, plus larges quand la part monte', () => {
  for (const n of [[1000, 200, 80, 20], [100, 100, 100, 100], [5000, 1, 0, 0], [830, 240, 92]]) {
    const e = etages(parts(n));
    e.forEach((x, i) => { assert.ok(x.haut > x.bas && x.bas > 0); if (i) { assert.ok(x.haut < e[i - 1].haut && x.haut <= e[i - 1].bas + .01, `étage ${i}`); assert.equal(x.y - e[i - 1].y, PAS); } });
  }
  assert.ok(etages(parts([100, 60, 30, 10]))[1].haut > etages(parts([100, 5, 3, 1]))[1].haut);
});
test('billets : la part de ceux qui passent est la part mesurée', () => {
  const p = parts([1000, 200, 80, 20]), l = Array.from({ length: 5000 }, (_, k) => niveau(k, p));
  [1, .2, .08, .02].forEach((v, e) => assert.ok(Math.abs(l.filter(x => x >= e).length / 5000 - v) < .003, `étape ${e}`));
  const vus = billets(60000, p, etages(p));
  assert.ok(vus.length > 5 && vus.length < 60 && vus.every(b => b.alpha >= 0 && b.alpha <= 1 && Number.isFinite(b.x + b.y)));
  assert.equal(billets(60000, [0, 0, 0, 0], etages([0, 0, 0, 0])).length, 0, 'aucune visite, aucun billet');
});
test('courbe : l’ancienne forme se relit sur une période plus longue ou plus courte', () => {
  assert.deepEqual(refaire([0, 10], 3), [0, 5, 10]);
  assert.deepEqual(refaire([1, 2, 3, 4, 5], 2), [1, 5]);
  assert.deepEqual(refaire([7], 3), [7, 7, 7]);
});
