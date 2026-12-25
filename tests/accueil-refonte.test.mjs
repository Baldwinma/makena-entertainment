// Accueil, retouches : « Coming up » (un clic ouvre la page, carte seule entière, fondu au défilement, deux couleurs au plus).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (o = {}) => { const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + '/', { waitUntil: 'load' }); return p; };

test('Coming up : chaque carte est un lien vers sa page, avec son bouton visible à la place du « + »', async () => {
  const h = await rendu('/');
  const cartes = [...h.matchAll(/<div id="ev-([a-z]+)" class="rowb[^>]*>([\s\S]*?)<\/div>(?=<div id="ev-|<\/div><\/div>)/g)];
  assert.ok(cartes.length >= 4, 'cartes trouvées');
  for (const [, id, c] of cartes) {
    assert.match(c, /^<a class="bk2" href="\/[a-z-]+"/, id + ' : la carte est un lien');
    assert.ok(!/aria-expanded|class="dtl"/.test(c), id + ' : plus de dépliage');
    assert.match(c, /<span class="go">[^<]+<\/span>/, id + ' : bouton visible');
  }
  assert.match(cartes.find(c => c[1] === 'portimao')[2], /href="\/portimao"[\s\S]*<span class="go">See the events/);
});

test('Coming up : un seul clic ouvre la page de la destination', async () => {
  const p = await page();
  await p.locator('#ev-portimao .bk2').scrollIntoViewIfNeeded();
  await p.click('#ev-portimao .bk2');
  await p.waitForURL(/\/portimao$/, { timeout: 5000 });
  assert.deepEqual(p.errs, []);
});

test('Coming up : une carte entière et le haut de la suivante (on voit qu’il y a une suite)', async () => {
  const p = await page();
  await p.locator('#ac-cscr').scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const s = document.getElementById('ac-cscr'), rs = [...s.querySelectorAll('.rowb')], z = s.getBoundingClientRect(), a = rs[0].getBoundingClientRect(), b = rs[1].getBoundingClientRect();
    return { n: rs.length, premiere: a.bottom <= z.bottom, suivante: b.top < z.bottom && b.bottom > z.bottom };
  });
  assert.ok(r.n > 1); assert.ok(r.premiere, 'première carte entière'); assert.ok(r.suivante, 'la suivante dépasse');
});

test('Coming up : au défilement, les cartes s’estompent en haut et en bas au lieu d’être coupées', async () => {
  const p = await page();
  const etat = () => p.evaluate(() => { const s = document.getElementById('ac-cscr'), cs = getComputedStyle(s); return { ft: parseFloat(cs.getPropertyValue('--ft')), fb: parseFloat(cs.getPropertyValue('--fb')), masque: cs.maskImage || cs.webkitMaskImage }; });
  await p.waitForFunction(() => parseFloat(getComputedStyle(document.getElementById('ac-cscr')).getPropertyValue('--fb')) >= 24, null, { timeout: 5000 }).catch(() => {});
  const debut = await etat();
  assert.equal(debut.ft, 0); assert.ok(debut.fb >= 24, 'fondu en bas : ' + debut.fb);
  await p.evaluate(() => { const s = document.getElementById('ac-cscr'); s.scrollTop = (s.scrollHeight - s.clientHeight) / 2; }); await p.waitForTimeout(150);
  const milieu = await etat();
  assert.ok(milieu.ft >= 24 && milieu.fb >= 24, JSON.stringify(milieu));
  assert.match(milieu.masque, /linear-gradient/);
  await p.evaluate(() => { const s = document.getElementById('ac-cscr'); s.scrollTop = s.scrollHeight; }); await p.waitForTimeout(150);
  const fin = await etat();
  assert.ok(fin.ft >= 24); assert.equal(fin.fb, 0);
});

// Les cartes « Group trips » (format, talon, fond) ont quitté l'accueil : leurs tests sont retirés.
test('blocs du bas : pas de grand vide entre la séparation et le titre', async () => {
  for (const w of [375, 820, 1280]) {
    const p = await page({ viewport: { width: w, height: 812 } });
    /* les blocs pas encore apparus sont décalés par leur animation : on mesure la mise en page au repos */
    await p.addStyleTag({ content: '*{transform:none!important;transition:none!important;animation:none!important}' });
    const r = await p.evaluate(() => { const v = s => { const e = document.querySelector(s); return e ? Math.round(Math.min(...[...e.querySelectorAll('.mk-tt, form, .wb, .cf, .pb')].map(x => x.getBoundingClientRect().top)) - e.getBoundingClientRect().top) : 0; };
      return { join: v('#join'), glr: v('#galerie'), n: document.querySelectorAll('#join, #galerie').length, padJoin: parseFloat(getComputedStyle(document.getElementById('join')).paddingTop) }; });
    assert.equal(r.n, 2);
    assert.ok(r.glr <= (w < 1000 ? 28 : 48), `${w} : ${r.glr}px de vide au-dessus de la galerie`);
    /* « Get on the list » : rembourrage de 32 à 48 px pour le détacher du bloc précédent (demande du propriétaire),
       plus au plus la marge de son formulaire (18 px) */
    assert.ok(r.padJoin <= 48 && r.join <= r.padJoin + 20, `${w} : ${r.join}px de vide au-dessus de join (rembourrage ${r.padJoin}px)`);
    await p.context().close();
  }
});
