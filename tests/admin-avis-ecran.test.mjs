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
  assert.equal(await p.getAttribute('[data-av-filtre="attente"]', 'aria-pressed'), 'true');
  assert.match(await p.textContent('[data-av-filtre="attente"]'), /1/);
  assert.equal(await p.locator('.ad-av-carte').count(), 1);
  assert.match(await p.textContent('.ad-av-carte'), /Too crowded/);
  assert.equal(await p.textContent('.ad-av-carte .ad-av-soiree'), 'Closing Night');
  await p.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/admin-avis-${largeur}.png` });
  await p.click('[data-av-publier="site:avis:pt27_closing_night:a"]');
  await p.waitForSelector('.ad-vide');
  assert.deepEqual(envois, [{ cle: 'site:avis:pt27_closing_night:a', statut: 'publie' }]);
  await p.click('[data-av-filtre="publie"]');
  assert.equal(await p.locator('.ad-av-carte').count(), 2);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
