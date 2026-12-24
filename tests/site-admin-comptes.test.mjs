// Écran « Comptes » et menus selon le rôle, dans le navigateur (vraie logique admin-site, base en mémoire).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire, createAdminToken } from './aide-admin.mjs';

const require = createRequire(import.meta.url);
const comptes = require('../netlify/functions/lib/comptes.js');
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('propriétaire : ajoute un compte éditeur, change son rôle, le supprime après confirmation', async () => {
  comptes.viderCache();
  const base = baseMemoire();
  for (const largeur of [375, 1280]) {
    const p = await ouvrirAdmin(b, srv, { base, largeur });
    await p.goto(srv.url + '/admin#/comptes');
    await p.waitForSelector('[data-co-groupe]');
    assert.ok(await p.$('.mka-nav a[href="#/comptes"][aria-current="page"]'));
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'pas de débordement à ' + largeur);
    await p.context().close();
  }
  const p = await ouvrirAdmin(b, srv, { base });
  await p.goto(srv.url + '/admin#/comptes');
  await p.click('[data-co-ajouter]');
  await p.fill('#co-nom', 'ama');
  await p.fill('#co-mdp', 'court');
  await p.click('#co-ajout [type=submit]');
  assert.match(await p.textContent('#co-ajout [data-co-err]'), /12/);
  await p.fill('#co-mdp', 'mot-de-passe-ama-123');
  await p.click('#co-ajout [data-co-role="editeur"]');
  await p.click('#co-ajout [type=submit]');
  await p.waitForSelector('[data-compte="ama"]');
  assert.match(await p.textContent('[data-ad-etat]'), /ama/);
  const stocke = JSON.parse(base.m.get(comptes.CLE).value);
  assert.equal(stocke[0].role, 'editeur');
  assert.ok(comptes.verifierMdp('mot-de-passe-ama-123', stocke[0].hash));
  await p.click('[data-compte="ama"]');
  await p.click('#co-modif [data-co-role="accueil"]');
  await p.click('#co-modif [type=submit]');
  await p.waitForFunction(() => /accueil|Door/i.test(document.querySelector('[data-ad-etat]').textContent) || document.querySelector('[data-ad-etat]').textContent.includes('Rôle'));
  assert.equal(JSON.parse(base.m.get(comptes.CLE).value)[0].role, 'accueil');
  p.once('dialog', d => { assert.match(d.message(), /ama/); d.accept(); });
  await p.click('[data-compte="ama"]');
  await p.click('[data-supprimer="ama"]');
  await p.waitForFunction(() => !document.querySelector('[data-compte="ama"]'));
  assert.deepEqual(JSON.parse(base.m.get(comptes.CLE).value), []);
  assert.deepEqual(p.errs, []);
});

test('éditeur : menus Pages et Images ; l’écran Comptes lui est refusé', async () => {
  comptes.viderCache();
  const base = baseMemoire();
  base.m.set(comptes.CLE, { value: JSON.stringify([{ nom: 'ama', role: 'editeur', hash: 'scrypt$a$b' }]), updated_at: 'v1', updated_by: 'x' });
  const p = await ouvrirAdmin(b, srv, { base, jeton: createAdminToken('ama', { role: 'editeur', src: 'compte' }) });
  await p.waitForSelector('[data-ad-ligne="accueil"]');
  assert.deepEqual(await p.$$eval('.mka-nav a', l => l.map(a => a.getAttribute('href'))), ['#/', '#/images']);
  await p.goto(srv.url + '/admin#/comptes');
  await p.waitForSelector('[data-ad-refus]');
  assert.deepEqual(p.errs, []);
});
