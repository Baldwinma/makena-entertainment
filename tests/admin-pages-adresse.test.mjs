// Fiche d'une page : « Changer l'adresse » sur place (l'ancienne redirige), message clair si l'adresse est prise.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

let srv, b;
before(async () => { const a = await import('./aide.mjs'); srv = await a.serveur(); b = await a.chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });
const apercu = { '**/*?apercu=1': r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>x</title>' }) };

const CAS = [
  { largeur: 1280, id: 'dc-welcome-party', avant: '/events/dc-welcome-party', apres: '/events/dc-opening-night' },
  { largeur: 375, id: 'privacy', dossier: 'autres', avant: '/privacy', apres: '/privacy-policy' },
];
for (const { largeur, id, dossier, avant, apres } of CAS) test(`changer l'adresse d'une page depuis sa fiche (${largeur})`, async () => {
  const { ouvrirAdmin, baseMemoire } = await import('./aide-admin.mjs');
  const base = baseMemoire();
  const p = await ouvrirAdmin(b, srv, { largeur, base, routes: apercu, langue: 'fr' });
  await p.goto(srv.url + '/admin#/');
  if (dossier) await p.click(`[data-ad-dossier="${dossier}"]`);
  await p.waitForSelector(`[data-ad-ligne="${id}"] a`, { state: 'attached' });
  await p.evaluate(i => document.querySelector(`[data-ad-ligne="${i}"] a`).click(), id);
  await p.waitForFunction(i => document.querySelector('[data-pg-fiche]')?.dataset.pgFiche === i, id);
  await p.click('[data-pg-adresse]');
  const champ = p.locator('[data-pg-adresse-champ]');
  assert.equal(await champ.inputValue(), avant);
  assert.ok(await champ.evaluate(i => parseFloat(getComputedStyle(i).fontSize) >= 16));
  /* adresse prise : refus nommé, rien ne change */
  await champ.fill('/events/dc-rnb-day-party');
  await p.click('[data-pg-adresse-ok]');
  await p.waitForSelector('[data-pg-adresse-err]:not(:empty)');
  assert.match(await p.textContent('[data-pg-adresse-err]'), /\S/);
  await champ.fill(apres);
  await p.click('[data-pg-adresse-ok]');
  await p.waitForFunction(a => document.querySelector('.ad-pg-chemin')?.textContent === a, apres);
  const e = JSON.parse(base.m.get('site:index').value).find(x => x.id === id);
  assert.equal(e.chemin, apres);
  assert.ok(e.anciens.includes(avant));
  const h = await p.$eval('[data-pg-adresse]', x => x.getBoundingClientRect().height);
  assert.ok(h >= 44, String(h));
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  assert.deepEqual(p.errs, []);
  await p.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/adresse-${largeur}.png` });
  await p.context().close();
});
