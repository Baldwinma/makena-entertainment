// Mémoire courte de l'admin : écran déjà vu montré tout de suite, relu derrière ; jamais une ancienne valeur après un envoi.
import './horloge.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { creerMemoire, enMemoire, LECTURES } from '../assets/admin/memoire.js';

const tic = () => new Promise(r => setTimeout(r));
function banc() {
  const b = { t: 0, n: 0, v: 1, nouveau: [] };
  b.m = creerMemoire({ maintenant: () => b.t, surNouveau: c => b.nouveau.push(c), lire: async () => { b.n++; return { v: b.v }; } });
  return b;
}
test('écran rouvert : réponse gardée, relue derrière, et prévenu seulement si elle a changé', async () => {
  const b = banc();
  assert.deepEqual(await b.m.ouvrir()('a'), { v: 1 });
  b.t = 5000; await b.m.ouvrir()('a'); assert.equal(b.n, 1, 'fraîche : pas de relecture');
  b.t = 20000; assert.deepEqual(await b.m.ouvrir()('a'), { v: 1 }); await tic(); assert.equal(b.n, 2); assert.deepEqual(b.nouveau, []);
  b.t = 40000; b.v = 2; assert.deepEqual(await b.m.ouvrir()('a'), { v: 1 }); await tic(); assert.deepEqual(b.nouveau, ['a']);
  assert.deepEqual(await b.m.ouvrir()('a'), { v: 2 });
  b.t += 6 * 60000; b.v = 3; assert.deepEqual(await b.m.ouvrir()('a'), { v: 3 }, 'trop vieille : on attend le serveur');
});
test('contenu d’une page : seulement s’il vient d’être préparé, sinon la version envoyée serait périmée', async () => {
  const b = banc(), page = 'admin-site?action=page&id=accueil';
  b.m.preparer(page); await tic(); b.v = 2;
  b.t = 3000; assert.deepEqual(await b.m.ouvrir()(page), { v: 1 });
  b.t = 11000; assert.deepEqual(await b.m.ouvrir()(page), { v: 2 }); assert.equal(b.n, 2);
});
test('relecture en échec : l’écran garde ses données, et c’est dit', async () => {
  let t = 0, panne = false; const echecs = [];
  const m = creerMemoire({ maintenant: () => t, surEchec: c => echecs.push(c), lire: async () => { if (panne) throw new Error('panne'); return { v: 1 }; } });
  await m.ouvrir()('a'); t = 20000; panne = true;
  assert.deepEqual(await m.ouvrir()('a'), { v: 1 }); await tic(); assert.deepEqual(echecs, ['a']);
});
test('même écran, deuxième lecture : toujours le serveur', async () => {
  const b = banc(), lire = b.m.ouvrir(); await lire('a'); b.v = 2;
  assert.deepEqual(await lire('a'), { v: 2 });
});
test('après un envoi : rien d’ancien, même une lecture partie avant', async () => {
  let finir; const m = creerMemoire({ lire: () => new Promise(r => { finir = r; }) });
  m.preparer('a'); const ancienne = finir; m.vider(); ancienne({ v: 'vieux' }); await tic();
  const p = m.ouvrir()('a'); finir({ v: 'neuf' });
  assert.deepEqual(await p, { v: 'neuf' });
});
test('préparée puis ouverte : une seule demande ; chaque écran reçoit sa copie', async () => {
  const b = banc(); b.m.preparer('a'); const x = await b.m.ouvrir()('a'); x.v = 99;
  assert.equal(b.n, 1); assert.deepEqual(await b.m.ouvrir()('a'), { v: 1 });
});
test('scan, envois et versions anciennes : jamais en mémoire', () => {
  for (const c of ['validate-ticket?ticket=x', 'check-in-ticket', 'admin-trip-blast', 'admin-site?action=reprise', 'admin-site?action=meta-jeton', 'admin-site?action=reglage&nom=emails&n=2&le=x']) assert.equal(enMemoire(c), false, c);
  for (const c of Object.values(LECTURES).flat()) assert.ok(enMemoire(c), c);
});
