// Lieux et artistes saisis une fois (Commun → Répertoire), choisis dans une liste depuis chaque event ;
// sans lieu ni line-up, le site n'affiche rien (jamais de « TBA »).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { completer, valider, TYPES } from '../netlify/functions/lib/site/champs.mjs';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire } from './aide-admin.mjs';

const P = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url)));
const REP = {
  lieux: [{ id: 'nosolo', nom: 'NoSoloÁgua', adresse: 'Praia da Rocha', ville: 'Portimão', carte: '' }],
  artistes: [{ id: 'dj-kofi', nom: 'DJ Kofi', role: 'DJ', instagram: '', photo: '' }, { id: 'mc-ama', nom: 'MC Ama', role: 'Host', instagram: '', photo: '' }],
};
const ctx = { base: 'https://makenaevents.com', url: 'https://makenaevents.com/x', page: { chemin: '/x' }, marque: { nom: 'Makena', nom_long: 'Makena Entertainment' }, repertoire: REP };
const carte = (h, id) => h.split(`data-id="${id}"`)[1].split('</article>')[0];

test('admin : répertoire des lieux et des artistes dans Commun ; champ « ref » validé', () => {
  const c = MODELES.commun.schema;
  assert.equal(c.find(x => x.cle === 'lieux')?.unique, 'id');
  assert.equal(c.find(x => x.cle === 'artistes')?.unique, 'id');
  assert.ok(TYPES.includes('ref'));
  const ev = MODELES.festival.schema.find(x => x.cle === 'evenements').champs;
  assert.deepEqual(ev.find(x => x.cle === 'lieu_ref'), { ...ev.find(x => x.cle === 'lieu_ref'), type: 'ref', source: 'lieux' });
  assert.equal(ev.find(x => x.cle === 'lineup').champs[0].source, 'artistes');
  const sch = [{ cle: 'r', type: 'ref', source: 'lieux' }];
  assert.equal(valider(sch, { r: 'nosolo' }).erreurs.length, 0);
  assert.ok(valider(sch, { r: 'Pas un id !' }).erreurs.length);
});

test('festival : lieu et line-up repris du répertoire ; sinon rien', () => {
  const evs = P.evenements.map((ev, i) => (i === 0 ? { ...ev, lieu: '', adresse: '', lieu_ref: 'nosolo', lineup: [{ artiste: 'dj-kofi' }, { artiste: 'mc-ama' }] } : { ...ev, lieu: '', adresse: '', lieu_ref: '', lineup: [] }));
  const h = MODELES.festival.rendre(completer(MODELES.festival.schema, { ...P, evenements: evs }), ctx).corps;
  const a = carte(h, evs[0].id), b = carte(h, evs[1].id);
  assert.match(a, /NoSoloÁgua, Praia da Rocha/);
  assert.match(a, /DJ Kofi · MC Ama/);
  assert.doesNotMatch(b, /TBA|Venue|Line-up/);
});

test('soirée : lieu du répertoire dans les infos, artistes ajoutés au line-up', () => {
  const d = JSON.parse(readFileSync(new URL('../donnees/pages/dc-all-white-boat-party.json', import.meta.url)));
  const h = MODELES.evenement.rendre(completer(MODELES.evenement.schema, { ...d, lieu: '', lieu_ref: 'nosolo', lineup: [{ artiste: 'dj-kofi' }] }), ctx).corps;
  assert.match(h, /NoSoloÁgua/);
  assert.match(h, /<small>DJ<\/small><b>DJ Kofi<\/b>/);
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('admin : le lieu d’un event se choisit dans une liste tirée du répertoire', async () => {
  const base = baseMemoire();
  const commun = completer(MODELES.commun.schema, JSON.parse(readFileSync(new URL('../donnees/pages/commun.json', import.meta.url))));
  base.m.set('site:page:en:commun', { value: JSON.stringify({ ...commun, ...REP }), updated_at: '2026-12-01T00:00:00+00:00' });
  const p = await ouvrirAdmin(b, srv, { base });
  await p.goto(srv.url + '/admin#/page/portimao');
  const sel = p.locator('select[data-chemin="evenements[0].lieu_ref"]');
  await sel.waitFor({ state: 'attached' });
  const opts = await sel.evaluate(s => [...s.options].map(o => [o.value, o.textContent]));
  assert.deepEqual(opts.map(o => o[0]), ['', 'nosolo']);
  assert.match(opts[1][1], /NoSoloÁgua/);
  assert.deepEqual(p.errs, []);
});
