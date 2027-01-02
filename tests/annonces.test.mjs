// Deux annonces : « annonce » montre les billets sans achat, « annonce_cache » ne montre aucun billet.
// Le serveur refuse le paiement d'un billet dont la page n'est pas en vente.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { completer } from '../netlify/functions/lib/site/champs.mjs';
import { venteLiee } from '../netlify/functions/lib/site/contenu.mjs';

const require = createRequire(import.meta.url);
const { venteDesPages } = require('../netlify/functions/lib/site-tickets.js');
const { setVentePages, venteFermee } = require('../netlify/functions/lib/ticket-catalog.js');

const P = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url)));
const F = MODELES.festival;
const ctx = { base: 'https://makenaevents.com', url: 'https://makenaevents.com/portimao', page: { chemin: '/portimao' }, marque: { nom: 'Makena', nom_long: 'Makena Entertainment' } };
const rendre = d => F.rendre(completer(F.schema, d), ctx);
const prog = h => h.split('id="programme"')[1] || '';

test('admin : le statut propose les deux annonces', () => {
  assert.deepEqual(F.schema.find(c => c.cle === 'statut').valeurs, ['annonce', 'annonce_cache', 'en_vente', 'passe']);
  assert.ok(MODELES.evenement.schema.find(c => c.cle === 'statut').valeurs.includes('annonce_cache'));
});

test('annonce (billets affichés) : releases et prix visibles, aucun bouton d’achat', () => {
  const { corps, barre } = rendre({ ...P, statut: 'annonce', ouverture: '' });
  const p = prog(corps);
  assert.match(p, /class="fs-dr[^"]*fs-dr--ap/);
  assert.match(p, /class="fs-rl"/);
  assert.doesNotMatch(p, /fs-add|fs-qp|fs-qm/);
  assert.match(p, /Not on sale yet/);
  assert.doesNotMatch(barre, /href="#passes"/);
  assert.doesNotMatch(corps, /pk-pick|class="pk-feuille|<dialog/);
});

test('annonce (billets affichés) + date future : la date d’ouverture remplace « Not on sale yet »', () => {
  const p = prog(rendre({ ...P, statut: 'annonce', ouverture: '2999-03-01' }).corps);
  assert.match(p, /fs-dr--ap/);
  assert.match(p, /On sale Mar 1/);
  assert.doesNotMatch(p, /fs-add/);
});

test('annonce (billets cachés) : ni tiroir, ni prix, ni pass', () => {
  const { corps } = rendre({ ...P, statut: 'annonce_cache', ouverture: '' });
  const p = prog(corps);
  assert.match(p, /class="fs-ev"/);
  assert.doesNotMatch(p, /fs-dr|fs-rl|fs-px|From €/);
  assert.doesNotMatch(corps, /id="passes"/);
});

test('les deux annonces passent en vente à la date d’ouverture', () => {
  for (const statut of ['annonce', 'annonce_cache']) {
    const p = prog(rendre({ ...P, statut, ouverture: '2001-01-01' }).corps);
    assert.match(p, /fs-add/, statut);
    assert.deepEqual(venteLiee({}, { statut, ouverture: '2001-01-01' }, '2027-01-01'), { statut_lie: 'en_vente', ouverture: '2001-01-01' });
  }
});

test('en vente : rien ne change (tiroirs avec achat)', () => {
  const p = prog(rendre({ ...P, statut: 'en_vente', ouverture: '' }).corps);
  assert.match(p, /fs-add/);
  assert.doesNotMatch(p, /fs-dr--ap/);
});

test('événement seul : annonce montre les billets sans achat, annonce_cache rien', () => {
  const E = MODELES.evenement;
  const ev = { ...P.evenements[0], slug: 'x', nom: 'Welcome Party', accroche: 'x', statut: 'annonce', date: '2027-06-05', debut: '22:00', ville: 'Portimão', pays: 'Portugal', billet_id: P.evenements[0].billet_id, inscription: '/sign-up', age_min: 18, photo_alt: '' };
  const r = d => E.rendre(completer(E.schema, d), ctx).corps;
  const a = r(ev);
  assert.match(a, /id="tickets"/);
  assert.match(a, /Not on sale yet/);
  assert.doesNotMatch(a, /ev-pl|ev-co|ev-ajout/);
  const c = r({ ...ev, statut: 'annonce_cache' });
  assert.doesNotMatch(c, /id="tickets"/);
});

test('serveur : billets d’une page annoncée refusés, rouverts à la date ou en vente', () => {
  const ids = P.evenements.map(e => e.billet_id);
  const pass = P.packages.liste[0].billet_id;
  const auj = '2027-01-15';
  setVentePages(venteDesPages([{ ...P, statut: 'annonce', ouverture: '' }]));
  assert.equal(venteFermee(ids[0], auj), true);
  assert.equal(venteFermee(pass, auj), true);
  assert.equal(venteFermee('billet_inconnu_des_pages', auj), false);
  setVentePages(venteDesPages([{ ...P, statut: 'annonce_cache', ouverture: '2027-01-10' }]));
  assert.equal(venteFermee(ids[0], auj), false);
  setVentePages(venteDesPages([{ ...P, statut: 'en_vente', ouverture: '', evenements: P.evenements.map((e, i) => (i === 0 ? { ...e, ouverture: '2027-02-01' } : e)) }]));
  assert.equal(venteFermee(ids[0], auj), true);
  assert.equal(venteFermee(ids[1], auj), false);
  assert.equal(venteFermee(pass, auj), false);
  setVentePages(venteDesPages([{ ...P, statut: 'passe' }]));
  assert.equal(venteFermee(ids[1], auj), true);
  /* un billet vendu par une autre page en vente reste ouvert */
  setVentePages(venteDesPages([{ ...P, statut: 'annonce' }, { ...P, statut: 'en_vente' }]));
  assert.equal(venteFermee(ids[1], auj), false);
  setVentePages(null);
});
