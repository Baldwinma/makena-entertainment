// AU6 : écran « Avis » de l'admin (propriétaire) : à valider d'abord, Publier / Masquer, compteurs par statut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const AVIS = () => [
  { cle: 'site:avis:pt27_closing_night:a', billet: 'pt27_closing_night', soiree: 'Closing Night', email: 'eve@x.co', prenom: 'Eve', note: 2, texte: 'Too crowded', statut: 'attente', date: '2027-06-14T10:00:00Z' },
  { cle: 'site:avis:pt27_closing_night:b', billet: 'pt27_closing_night', email: 'dan@x.co', prenom: 'Dan', note: 5, texte: 'Best night', statut: 'publie', date: '2027-06-14T09:00:00Z' },
];

for (const largeur of [375, 1280]) test(`Avis (${largeur}) : à valider d'abord, Publier fait passer l'avis dans Publiés`, async () => {
  const envois = [];
  const p = await ouvrirAdmin(b, srv, { largeur });
  await p.route('**/.netlify/functions/admin-avis', r => {
    if (r.request().method() === 'POST') { envois.push(JSON.parse(r.request().postData())); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ avis: AVIS() }) });
  });
  await p.evaluate(() => { location.hash = '#/avis'; });
  await p.waitForSelector('[data-av-filtre]');
  assert.equal(await p.getAttribute('[data-av-filtre="attente"]', 'aria-selected'), 'true');
  assert.match(await p.textContent('[data-av-filtre="attente"]'), /1/);
  assert.equal(await p.locator('[data-av]').count(), 1);
  assert.match(await p.textContent('[data-av]'), /Too crowded/);
  assert.equal(await p.textContent('[data-av] .av-soiree'), 'Closing Night, 14 juin 2027');
  await p.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/admin-avis-${largeur}.png` });
  await p.click('[data-av-publier="site:avis:pt27_closing_night:a"]');
  await p.waitForSelector('[data-av-fini]');
  assert.deepEqual(envois, [{ cle: 'site:avis:pt27_closing_night:a', statut: 'publie' }]);
  await p.click('[data-av-filtre="publie"]');
  assert.equal(await p.locator('[data-av]').count(), 2);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('un seul avis à la fois ; la note en ligne bouge ; Annuler remet à lire ; un refus du serveur le ramène', async () => {
  let avis = [...AVIS(), { cle: 'site:avis:pt27_closing_night:c', billet: 'pt27_closing_night', email: 'ana@x.co', prenom: 'Ana', note: 1, texte: 'Meh', statut: 'attente', date: '2027-06-14T08:00:00Z' }], panne = false;
  const p = await ouvrirAdmin(b, srv, { largeur: 390, contexte: { reducedMotion: 'no-preference' } });
  await p.route('**/.netlify/functions/admin-avis', r => {
    if (r.request().method() === 'POST') { if (panne) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"x"}' }); const c = JSON.parse(r.request().postData()); avis = avis.map(a => (a.cle === c.cle ? { ...a, statut: c.statut } : a)); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ avis }) });
  });
  await p.evaluate(() => { location.hash = '#/avis'; });
  await p.waitForSelector('[data-av]');
  const note = v => p.waitForFunction(x => document.querySelector('[data-av-moyenne]').textContent.startsWith(x), v);
  assert.equal(await p.locator('[data-av]').count(), 1);
  assert.equal(await p.getAttribute('[data-av-reste]', 'data-av-reste'), '1');
  await note('5,0');
  panne = true; await p.click('[data-av-publier]');
  await p.waitForFunction(() => !document.querySelector('[data-av-publier]').disabled);
  assert.match(await p.textContent('[data-av]'), /Too crowded/, 'l’avis refusé par le serveur est toujours là');
  assert.equal(await p.$eval('[data-av]', x => getComputedStyle(x).opacity), '1'); panne = false;
  await p.click('[data-av-publier]');
  await p.waitForFunction(() => /Meh/.test(document.querySelector('[data-av]').textContent));
  await note('3,5');
  assert.match(await p.textContent('[data-av-en-ligne]'), /2 avis/);
  await p.click('[data-ad-etat] button');
  await p.waitForFunction(() => /Too crowded/.test(document.querySelector('[data-av]').textContent));
  assert.equal(avis[0].statut, 'attente');
  await note('5,0');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
