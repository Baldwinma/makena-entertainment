// Éditeur de page : ce qui change souvent d'abord (titre, textes, photos, dates) ; les réglages techniques dans « Avancé », juste avant Google.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('schémas : le code statistiques est « avancé » sur chaque modèle, jamais le titre, la photo ni les dates', () => {
  for (const [nom, m] of Object.entries(MODELES)) for (const c of m.schema) {
    if (c.cle === 'slug') assert.equal(c.avance, true, nom + ' slug');
    if (['titre', 'nom', 'photo', 'photo_haut', 'debut', 'fin', 'date', 'accroche', 'statut'].includes(c.cle)) assert.ok(!c.avance, `${nom} ${c.cle}`);
  }
});

test('Portimão : le titre ouvre le formulaire, les photos suivent, le technique est rangé dans « Avancé »', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 390, sections: 'une' });
  await p.goto(srv.url + '/admin#/page/portimao');
  await p.waitForSelector('[data-pe-champs] .mka-section');
  const secs = await p.$$eval('[data-pe-champs] .mka-form > .mka-section', l => l.map(s => ({ titre: s.querySelector('h2, legend')?.textContent, champs: [...s.querySelectorAll('[data-chemin]')].map(x => x.dataset.chemin) })));
  assert.equal(secs[0].champs[0], 'titre');
  assert.ok(secs[1].champs.includes('photo_haut'), 'les photos en deuxième');
  assert.ok(secs[2].champs.includes('debut'), 'les dates en troisième');
  const i = secs.findIndex(s => s.champs.includes('slug'));
  assert.equal(secs[i].titre, 'Avancé');
  assert.match(secs[i + 1].titre, /Google/);
  assert.ok(secs[i].champs.includes('code_pays'));
  /* rien ne se perd : chaque champ du schéma est là une fois */
  const tous = secs.flatMap(s => s.champs);
  assert.equal(new Set(tous).size, tous.length);
  for (const c of MODELES.festival.schema.filter(c => !['groupe', 'liste'].includes(c.type))) assert.ok(tous.includes(c.cle), c.cle);
  assert.deepEqual(p.errs, []);
});
