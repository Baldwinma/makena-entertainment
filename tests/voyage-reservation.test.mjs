// Page du séjour (/afriskii) : sous les forfaits, « Who's coming », forfait ski, « How to pay » et l'addition.
// « Reserve » mène à la page de réservation avec les choix déjà faits, fenêtre des voyageurs ouverte.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne, rendu as rendre, voyagesEnVente } from './aide.mjs';
/* Afriskii peut rester en liste d'intérêt dans le dépôt : la réservation n'existe qu'en vente, ces tests le servent en vente. */
const lire = voyagesEnVente('afriskii');
const rendu = chemin => rendre(chemin, lire);

let srv, nav;
before(async () => { srv = await serveur(lire); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });
const texte = (p, s) => p.textContent(s).then(t => t.replace(/\s+/g, ' ').trim());

test('page rendue : étapes de réservation sous les forfaits, seulement pour un séjour relié à une réservation', async () => {
  const h = await rendu('/afriskii');
  assert.match(h, /data-sejour='\{/);
  assert.match(h, /name="sj-chambre" value="shared" checked/, 'forfait mis en avant choisi d’avance');
  assert.match(h, /name="sj-chambre" value="private"/);
  assert.doesNotMatch(h, /name="sj-chambre" value="all-access"/, 'un forfait sans chambre ne se réserve pas ici');
  assert.match(h, /My crew/); assert.match(h, /How to pay/);
  assert.match(h, /assets\/site\/sejour\.css/); assert.match(h, /assets\/site\/sejour\.js/);
  assert.ok(h.indexOf('data-sj-nombre') > h.indexOf('vo-pxs'), 'après les cartes de forfaits');
  assert.doesNotMatch(await rendu('/jamaica'), /data-sejour=/);
});

test('choix faits sur la page du séjour, repris sur la page de réservation avec la fenêtre ouverte', async () => {
  const ctx = await nav.newContext({ viewport: { width: 375, height: 860 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url + '/afriskii');
  assert.equal(await p.isVisible('[data-sj-nombre]'), true, 'chambre partagée choisie d’avance : on peut dire qui vient');
  assert.equal(await p.isDisabled('[data-sj-reserver]'), true);
  await p.check('input[name="sj-nombre"][value="crew"]');
  await p.click('[data-sj-crew] [data-sj-plus]');
  await p.click('[data-sj-ski] [data-sj-plus]');
  await p.check('input[name="sj-mode"][value="full"]');
  assert.match(await texte(p, '[data-sj-total]'), /\$3,400/);
  assert.match(await texte(p, '[data-sj-reserver]'), /4 spots/);
  await Promise.all([p.waitForURL(/\/afriskii-snow-escape\?/), p.click('[data-sj-reserver]')]);
  const u = new URL(p.url());
  assert.deepEqual([u.searchParams.get('room'), u.searchParams.get('guests'), u.searchParams.get('ski'), u.searchParams.get('pay')], ['shared', '4', '1', 'full']);
  await p.waitForSelector('dialog[data-sj-dialogue][open]');
  assert.equal(await texte(p, '[data-sj-places]'), '4');
  assert.equal(await texte(p, '[data-sj-forfaits]'), '1');
  assert.match(await texte(p, '[data-sj-resume]'), /4 people/);
  assert.match(await texte(p, '[data-sj-resume]'), /No balance due/);
  assert.deepEqual(errs, []);
  await ctx.close();
});

for (const largeur of [375, 1280]) {
  test(`étapes sur la page du séjour à ${largeur}px : cibles de 44 px, texte lisible, pas de débordement`, async () => {
    const ctx = await nav.newContext({ viewport: { width: largeur, height: 860 } }); await horsLigne(ctx);
    const p = await ctx.newPage(); await p.goto(srv.url + '/afriskii');
    await p.check('input[name="sj-nombre"][value="crew"]');
    const m = await p.evaluate(() => {
      const vus = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent);
      const cibles = vus('.sj-ici .sj-seg label, .sj-ici .sj-st button, .sj-ici [data-sj-reserver]').map(e => e.getBoundingClientRect());
      const tailles = vus('.sj-ici *').filter(e => e.children.length === 0 && e.textContent.trim()).map(e => parseFloat(getComputedStyle(e).fontSize));
      return { n: cibles.length, petites: cibles.filter(b => b.width < 44 || b.height < 44).length, min: Math.min(...tailles), deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    assert.ok(m.n >= 12, 'cibles trouvées : ' + m.n);
    assert.equal(m.petites, 0);
    assert.ok(m.min >= 12, 'texte : ' + m.min);
    assert.ok(m.deborde <= 0);
    await ctx.close();
  });
}
