// Portimão 2027 (5–13 juin) : programme du flyer, 13 soirées, mêmes 6 releases pour toutes, en euros.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { rendu } from './aide.mjs';
import { DEFAUTS, INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { valider } from '../netlify/functions/lib/site/champs.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

const require = createRequire(import.meta.url);
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');

/* [slug de la page, nom, date, début, fin, type] — dans l'ordre du flyer */
const PROGRAMME = [
  ['welcome-party', 'Welcome Party', '2027-06-05', '22:00', '04:00', 'nuit'],
  ['brunch-day-party-june-6', 'Brunch & Day Party', '2027-06-06', '12:00', '20:00', 'jour'],
  ['sunday-funday', 'Sunday Funday', '2027-06-06', '22:00', '04:00', 'nuit'],
  ['festival-kick-off', 'Official Festival Kick-Off', '2027-06-07', '22:00', '04:00', 'nuit'],
  ['all-white-day', 'All White Day', '2027-06-08', '12:00', '20:00', 'jour'],
  ['all-white-night', 'All White Night', '2027-06-08', '22:00', '04:00', 'nuit'],
  ['amapiano-vs-afrobeat', 'Amapiano vs Afrobeat Night', '2027-06-09', '22:00', '04:00', 'nuit'],
  ['soca-dancehall-kompa-reggaeton', 'Soca · Dancehall · Kompa · Reggaeton Night', '2027-06-10', '22:00', '04:00', 'nuit'],
  ['red-flag-party', 'Red Flag Party', '2027-06-11', '22:00', '04:00', 'nuit'],
  ['rnb-day-party', 'RnB Day Party', '2027-06-12', '12:00', '20:00', 'jour'],
  ['throwback-2000-hits', 'Throwback 2000 Hits', '2027-06-12', '22:00', '04:00', 'nuit'],
  ['brunch-day-party-june-13', 'Brunch & Day Party', '2027-06-13', '12:00', '20:00', 'jour'],
  ['closing-night', 'Makena Closing Night', '2027-06-13', '22:00', '04:00', 'nuit'],
];
const RELEASES = [['Community Release', 1500, 20], ['Early Bird', 2000, 30], ['First Release', 2500, 80],
  ['Second Release', 3000, 170], ['Third Release', 4000, 200], ['Final Release', 5000, 100]];
const billet = s => 'pt27_' + s.replace(/-/g, '_');

test('catalogue : 13 billets 2027 en euros, mêmes 6 releases (600 places)', () => {
  for (const [s, nom] of PROGRAMME) {
    const b = catalogue.getTicketDefinition(billet(s));
    assert.ok(b, `billet ${billet(s)}`);
    assert.equal(b.currency, 'eur');
    assert.equal(b.name, nom);
    assert.deepEqual(b.tiers.map(t => [t.name, t.amount, t.capacity]), RELEASES);
    assert.deepEqual(b.tiers.map(t => t.id), ['tier_1', 'tier_2', 'tier_3', 'tier_4', 'tier_5', 'tier_6']);
  }
  assert.equal(RELEASES.reduce((s, r) => s + r[2], 0), 600);
});

test('pages des soirées 2027 : annoncées ou en vente, valides, à la bonne date, sans releases ni quantités', async () => {
  for (const [s, nom, date, debut, fin, type] of PROGRAMME) {
    const id = 'portimao-2027-' + s;
    const ix = INDEX.find(p => p.id === id);
    assert.ok(ix, `index ${id}`);
    assert.equal(ix.chemin, '/events/' + id);
    const d = DEFAUTS[id];
    const r = valider(MODELES.evenement.schema, d);
    assert.ok(r.ok, id + ' ' + JSON.stringify(r.erreurs));
    assert.deepEqual([d.nom, d.date, d.debut, d.fin, d.type, d.billet_id], [nom, date, debut, fin, type, billet(s)]);
    const html = await rendu('/events/' + id);
    /* le dépôt les garde « annoncées » (achat fermé) jusqu'à l'ouverture ; rendu() les sert en vente pour vérifier le choix des billets */
    assert.ok(['annonce', 'en_vente'].includes(d.statut), `${id} annoncée ou en vente (${d.statut})`);
    assert.match(html, new RegExp(`class="ev-tt" data-ticket-id="${billet(s)}"`), `${id} : choix des billets`);
    assert.doesNotMatch(html, /id="releases"|class="ev-rel"/, `${id} : pas de section releases`);
    for (const [n] of RELEASES) assert.ok(!html.includes(`<th scope="row">${n}</th>`), `${id} : ${n} absent`);
  }
});

test('page Portimão : programme 2027 complet, prix « dès 15 € », sans l’édition 2026', async () => {
  const r = valider(MODELES.festival.schema, DEFAUTS.portimao);
  assert.ok(r.ok, JSON.stringify(r.erreurs));
  const html = await rendu('/portimao');
  const pg = html.split('<section class="fs-rc fs-pg" id="programme">')[1]?.split('</section>')[0] || '';
  assert.equal((pg.match(/<article class="fs-ev"/g) || []).length, 13);
  assert.doesNotMatch(pg, /href="\/events\//, 'pages des soirées archivées : on achète dans le programme');
  assert.equal((pg.match(/<div class="fs-dr" data-ticket-id="pt27_/g) || []).length, 13);
  assert.equal((pg.match(/class="now"><small>On sale<\/small><span>Community<\/span><b>€15<\/b>/g) || []).length, 13);
  assert.match(html, /href="#programme"/);
  assert.doesNotMatch(html, /id="recap"|fs-tout/);
});

test('aucune quantité de billets affichée côté site (seulement dans l’admin)', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const f of ['assets/site/paliers.js', 'assets/site/panier.js']) {
    const src = await readFile(new URL('../' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\.remaining\b/, f);
  }
});

test('Portimão : ventes ouvertes depuis le 18 décembre 2026 (date de la page, validFrom pour Google)', async () => {
  assert.equal(DEFAUTS.portimao.ouverture, '2026-12-18');
  /* la page du dépôt telle quelle (sans la mise en vente forcée des tests) */
  const html = await rendu('/portimao', async () => null);
  assert.match(html, /"validFrom": ?"2026-12-18/);
  assert.match(html, /"availability": ?"https:\/\/schema.org\/InStock"/);
});
