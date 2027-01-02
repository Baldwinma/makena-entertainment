// Page de réservation d'un séjour masqué ou fini : plus de formulaire à remplir pour rien (le paiement le refuse), un mot clair et
// les autres voyages. La page du séjour lit aussi les prix de l'écran « Séjours », comme le paiement.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { serveur, chromium, horsLigne, rendu, enVente } from './aide.mjs';

const require = createRequire(import.meta.url);
const { DEFAUTS_SEJOURS, finDesReservations, sejourTermine } = require('../netlify/functions/lib/trips.js');
const LOIN = '2099-02-08';
const AS = DEFAUTS_SEJOURS.find(s => s.code === 'AS2027');
const reglage = x => JSON.stringify({ sejours: [{ ...AS, fin: LOIN, ...x }] });
const lecteur = (x, pages = {}) => async k => (k === 'site:sejours' ? reglage(x) : pages[k] ?? enVente(k));
const PAGE = '/afriskii-snow-escape';

test('séjour ouvert : choix de chambre ; masqué ou fini : réservations fermées, lien vers les voyages', async () => {
  const ouvert = await rendu(PAGE, lecteur({}));
  assert.match(ouvert, /name="sj-chambre"/); assert.doesNotMatch(ouvert, /data-sj-ferme>/);
  for (const x of [{ masque: true }, { fin: '2020-02-08' }]) {
    const h = await rendu(PAGE, lecteur(x));
    assert.match(h, /data-sj-ferme>/); assert.doesNotMatch(h, /name="sj-chambre"/);
    assert.match(h, /class="mk-btn mk-btn--org" href="\/trips"/); assert.doesNotMatch(h, /href="#reserver"/);
  }
});

test('page du séjour en vente : prix de l’écran Séjours (pas ceux du code), bloc absent une fois fini', async () => {
  const brut = JSON.parse(readFileSync(new URL('../donnees/pages/afriskii.json', import.meta.url), 'utf8'));
  const pages = { 'site:page:en:afriskii': JSON.stringify({ ...brut, statut: 'en_vente', fin: LOIN }) };
  const cher = { chambres: AS.chambres.map(c => ({ ...c, prix: c.prix + 111 })) };
  const h = await rendu('/afriskii', lecteur(cher, pages));
  assert.match(h, /"prix":96100/, '850 $ + 111 $'); assert.doesNotMatch(h, /"prix":85000/);
  assert.doesNotMatch(await rendu('/afriskii', lecteur({ fin: '2020-02-08' }, pages)), /data-sejour=/);
});

test('fin des réservations : l’instant exact où le séjour devient « fini »', () => {
  const t = finDesReservations({ endsOn: '2027-02-08' });
  assert.equal(sejourTermine({ endsOn: '2027-02-08' }, t - 1), false); assert.equal(sejourTermine({ endsOn: '2027-02-08' }, t), true);
  assert.equal(finDesReservations({}), Infinity);
});

let srv, nav;
before(async () => { srv = await serveur(lecteur({ masque: true })); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });
test('séjour masqué : page sans erreur ni débordement ; le retour d’un paiement montre toujours la confirmation', async () => {
  for (const largeur of [360, 1280]) {
    const ctx = await nav.newContext({ viewport: { width: largeur, height: 860 } }); await horsLigne(ctx);
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(srv.url + PAGE + '?room=shared&go=1');
    assert.ok(await p.isVisible('[data-sj-ferme]'));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.CAPTURE) await p.locator('#reserver').screenshot({ path: `${process.env.CAPTURE}/ferme-${largeur}.png` });
    await p.goto(srv.url + PAGE + '?booking=success&ref=AS2027-ABC');
    assert.equal(await p.textContent('[data-sj-ref]'), 'AS2027-ABC');
    assert.deepEqual(errs, []);
    await ctx.close();
  }
});
