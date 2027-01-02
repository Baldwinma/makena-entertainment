// AM5 : « npm run test:vite » ne lance que les tests concernés par les fichiers changés.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testsTouches } from '../outils/tests/touches.mjs';

const TESTS = [
  { nom: 'tests/a.test.mjs', contenu: "require('../netlify/functions/lib/avis.js')" },
  { nom: 'tests/b.test.mjs', contenu: "import x from '../assets/admin/formulaire.js'" },
  { nom: 'tests/c.test.mjs', contenu: 'rien' },
];

test('tests touchés : un test changé, un fichier importé par un test ; rien de connu → aucun', () => {
  assert.deepEqual(testsTouches(['netlify/functions/lib/avis.js'], TESTS), ['tests/a.test.mjs']);
  assert.deepEqual(testsTouches(['tests/c.test.mjs', 'assets/admin/formulaire.js'], TESTS), ['tests/b.test.mjs', 'tests/c.test.mjs']);
  assert.deepEqual(testsTouches(['README.md'], TESTS), []);
});

test('tests touchés : un CSS ou un fichier partagé par nom (admin.css) trouve les tests qui le citent', () => {
  const t = [...TESTS, { nom: 'tests/d.test.mjs', contenu: "lire('assets/admin/admin.css')" }];
  assert.deepEqual(testsTouches(['assets/admin/admin.css'], t), ['tests/d.test.mjs']);
});
