// Les pages ouvertes par un test sont fermées à sa fin ; celles d'un before() restent ouvertes pour tout le fichier.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from './aide.mjs';

let b, partagee, oubliee;
before(async () => { b = await chromium.launch(); partagee = await b.newPage(); });
after(() => b.close());

test('un test peut oublier de fermer sa page', async () => {
  oubliee = await (await b.newContext()).newPage();
  assert.equal(oubliee.isClosed(), false);
});

test('la page oubliée est fermée avant le test suivant, la page partagée reste ouverte', () => {
  assert.equal(oubliee.isClosed(), true);
  assert.equal(partagee.isClosed(), false);
});
