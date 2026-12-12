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
  assert.match(cartes.find(c => c[1] === 'portimao')[2], /href="\/afronation"[\s\S]*<span class="go">See the events/);
});

test('Coming up : un seul clic ouvre la page de la destination', async () => {
  const p = await page();
  await p.locator('#ev-portimao .bk2').scrollIntoViewIfNeeded();
  await p.click('#ev-portimao .bk2');
  await p.waitForURL(/\/afronation$/, { timeout: 5000 });
  assert.deepEqual(p.errs, []);
});

test('Coming up : une carte seule est entière, sans fondu ni défilement', async () => {
  const p = await page();
  await p.locator('#ac-cscr').scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const s = document.getElementById('ac-cscr'), rs = [...s.querySelectorAll('.rowb')].filter(x => !x.hidden), c = rs[0].getBoundingClientRect(), z = s.getBoundingClientRect(), cs = getComputedStyle(s);
    return { n: rs.length, marge: Math.round(z.bottom - c.bottom), defile: s.scrollHeight - s.clientHeight, bas: cs.getPropertyValue('--fb').trim(), haut: cs.getPropertyValue('--ft').trim() };
  });
  assert.equal(r.n, 1, 'une seule carte en vente dans le contenu par défaut');
  assert.ok(r.marge >= 12, `la carte et son halo ont la place sous eux (${r.marge}px)`);
  assert.ok(r.defile <= 1, `rien à faire défiler (${r.defile}px)`);
  assert.deepEqual([r.haut, r.bas], ['0px', '0px']);
});

test('Coming up : au défilement, les cartes s’estompent en haut et en bas au lieu d’être coupées', async () => {
  const p = await page();
  /* le script peut ne pas être encore prêt au premier clic : on recommence jusqu'à ce que le filtre ait basculé */
  for (let i = 0; i < 20 && await p.getAttribute('#ac-cfl [data-f="all"]', 'aria-pressed') !== 'true'; i++) { await p.click('#ac-cfl [data-f="all"]'); await p.waitForTimeout(150); }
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

for (const theme of ['light', 'dark']) test(`Coming up (${theme}) : contour des cartes en deux couleurs au plus, halo discret`, async () => {
  const p = await page({ colorScheme: theme });
  await p.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
  const r = await p.evaluate(() => {
    const row = document.querySelector('.ac .rowb.ft'), bd = row.querySelector('.bd.pulse'), cs = getComputedStyle(bd, '::before');
    const coul = new Set((cs.backgroundImage.match(/(rgba?|color)\([^)]+\)/g) || []));
    const ombre = getComputedStyle(row).boxShadow;
    const tokens = getComputedStyle(document.documentElement);
    return { n: coul.size, ombre, c1: tokens.getPropertyValue('--c1').trim(), c2: tokens.getPropertyValue('--c2').trim(), org: tokens.getPropertyValue('--org').trim(), teal: tokens.getPropertyValue('--teal').trim(), pink: tokens.getPropertyValue('--pink').trim(), flou: getComputedStyle(bd, '::after').filter };
  });
  assert.equal(r.n, 2, 'deux couleurs dans le contour');
  assert.equal(r.c1, theme === 'light' ? r.org : r.teal); assert.equal(r.c2, r.pink);
  const flous = (r.ombre.match(/-?[\d.]+px/g) || []).map(parseFloat);
  assert.ok(Math.max(...flous) <= 8, 'halo : ' + r.ombre);
  assert.ok(parseFloat((r.flou.match(/blur\(([\d.]+)px\)/) || [])[1] || 0) <= 4, 'flou du contour : ' + r.flou);
});

// Group trips : carte au format fixe, étiquette (talon) qui revient, pas de vide au-dessus du bloc.
test('Group trips : nom et date sur une même ligne sans se toucher, lieu dessous, résumé sur une ligne gardée même vide', async () => {
  const h = await rendu('/');
  const cartes = [...h.matchAll(/<div class="bdy">([\s\S]*?)<\/div><\/div><a class="ps"/g)].map(m => m[1]);
  assert.ok(cartes.length >= 2, 'cartes trouvées');
  for (const c of cartes) assert.match(c, /^<div class="hd"><h3>[^<]+<\/h3><span class="dte">[^<]+<\/span><\/div><p class="mono">[^<]*<\/p><p class="rcp">[^<]*<\/p>$/);
  for (const w of [320, 375, 1280]) {
    const p = await page({ viewport: { width: w, height: 812 } });
    /* un nom très long : il rétrécit, la date reste entière */
    await p.evaluate(() => { const c = document.querySelectorAll('.ac .pass')[1]; c.querySelector('h3').textContent = 'Jamaica group trip with all the family and friends'; c.querySelector('.rcp').textContent = ''; dispatchEvent(new Event('resize')); });
    await p.waitForTimeout(250);
    const r = await p.evaluate(() => [...document.querySelectorAll('.ac .pass')].map(c => {
      const q = s => c.querySelector(s), b = s => q(s).getBoundingClientRect(), h3 = q('h3'), cs = getComputedStyle(h3), rc = getComputedStyle(q('.rcp'));
      return { ecart: Math.round(b('.dte').left - b('h3').right), ligne: Math.abs((b('h3').top + b('h3').bottom) / 2 - (b('.dte').top + b('.dte').bottom) / 2) < 8, fs: parseFloat(cs.fontSize), dtfs: parseFloat(getComputedStyle(q('.dte')).fontSize), dtEntier: q('.dte').scrollWidth <= q('.dte').clientWidth + 1, coupe: h3.scrollWidth > h3.clientWidth + 1, ell: cs.textOverflow,
        ordre: b('.hd').bottom <= b('.mono').top + 1 && b('.mono').bottom <= b('.rcp').top + 1, rcH: Math.round(b('.rcp').height), rcLh: parseFloat(rc.lineHeight), rcEll: rc.textOverflow + '/' + rc.whiteSpace, h: Math.round(b('.pm').height), dansCarte: b('.dte').right <= b('.bdy').right + 1 };
    }));
    assert.ok(r.length >= 2);
    for (const x of r) {
      assert.ok(x.ligne, `${w} : nom et date alignés`); assert.ok(x.ecart >= 8, `${w} : écart nom/date ${x.ecart}px`); assert.ok(x.dtEntier && x.dansCarte, `${w} : date entière`);
      assert.ok(x.fs >= 14 && x.dtfs >= 12 && x.dtfs < x.fs, `${w} : tailles ${x.fs}/${x.dtfs}`);
      assert.ok(x.ordre, `${w} : nom, lieu, résumé dans l'ordre`);
      assert.ok(Math.abs(x.rcH - x.rcLh) <= 2, `${w} : résumé sur une ligne (${x.rcH}px)`); assert.equal(x.rcEll, 'ellipsis/nowrap');
    }
    assert.ok(w < 375 ? r[1].fs <= r[0].fs : r[1].fs < r[0].fs, `${w} : le nom trop long rétrécit (${r[1].fs} / ${r[0].fs})`);
    assert.ok(r[0].fs >= 16, `${w} : un nom courant reste lisible (${r[0].fs}px)`);
    assert.ok(!r[1].coupe || r[1].ell === 'ellipsis', `${w} : nom jamais coupé net`);
    assert.equal(new Set(r.map(x => x.h)).size, 1, `${w} : cartes de même hauteur ${r.map(x => x.h)}`);
    assert.deepEqual(p.errs, []); await p.context().close();
  }
});

test('Group trips : le talon arraché est remis en place au retour sur la page', async () => {
  const p = await page();
  await p.route('**/afriskii**', r => r.fulfill({ status: 204 })); /* la page de destination ne s'ouvre pas : on reste pour simuler le retour */
  const ps = p.locator('.ac .pass .ps').first(); await ps.scrollIntoViewIfNeeded();
  const q = await ps.boundingBox();
  await p.mouse.move(q.x + 30, q.y + q.height / 2); await p.mouse.down(); await p.mouse.move(q.x + 120, q.y + q.height / 2, { steps: 4 }); await p.mouse.move(q.x + 260, q.y + q.height / 2, { steps: 4 }); await p.mouse.up();
  await p.waitForTimeout(1200);
  assert.ok(await p.evaluate(() => document.querySelector('.ac .pass').classList.contains('torn')), 'talon arraché');
  await p.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))); await p.waitForTimeout(900);
  const r = await p.evaluate(() => { const c = document.querySelector('.ac .pass'), s = c.querySelector('.ps'), cs = getComputedStyle(s); return { torn: c.classList.contains('torn'), gone: s.classList.contains('gone'), op: +cs.opacity, tr: cs.transform, pe: cs.pointerEvents, dx: Math.round(s.getBoundingClientRect().left - c.getBoundingClientRect().left) }; });
  assert.deepEqual({ torn: r.torn, gone: r.gone, op: r.op, pe: r.pe }, { torn: false, gone: false, op: 1, pe: 'auto' });
  assert.ok(Math.abs(r.dx) <= 1, 'talon à sa place : ' + r.dx);
  await p.context().close();
});

test('Group trips et suivants : pas de grand vide entre la séparation et le titre ; les cartes défilent bord à bord', async () => {
  for (const w of [375, 820, 1280]) {
    const p = await page({ viewport: { width: w, height: 812 } });
    /* les blocs pas encore apparus sont décalés par leur animation : on mesure la mise en page au repos */
    await p.addStyleTag({ content: '*{transform:none!important;transition:none!important;animation:none!important}' });
    const r = await p.evaluate(() => { const v = s => { const e = document.querySelector(s); return e ? Math.round(Math.min(...[...e.querySelectorAll('.mk-tt, form, .cf, .pb')].map(x => x.getBoundingClientRect().top)) - e.getBoundingClientRect().top) : 0; };
      const t = document.querySelector('#ac-tks'), q = t.getBoundingClientRect();
      return { trips: v('#trips'), pst: v('#pst'), join: v('#join'), glr: v('#galerie'), defile: getComputedStyle(t).overflowX !== 'visible' && t.scrollWidth > t.clientWidth + 2, g: Math.round(q.left), d: Math.round(innerWidth - q.right) }; });
    for (const k of ['trips', 'pst', 'join', 'glr']) assert.ok(r[k] <= (w < 1000 ? 28 : 48), `${w} : ${r[k]}px de vide au-dessus de ${k}`);
    if (r.defile) assert.deepEqual([r.g, r.d], [0, 0], `${w} : la bande de cartes va d'un bord à l'autre`);
    await p.context().close();
  }
});

for (const theme of ['light', 'dark']) test(`Group trips (${theme}) : le fond de la carte se détache du fond de la page`, async () => {
  const p = await page({ colorScheme: theme });
  const r = await p.evaluate(() => { const c = document.querySelector('.ac .pm'), fond = e => { while (e) { const k = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)/.test(k)) return k; e = e.parentElement; } };
    return { carte: getComputedStyle(c).backgroundColor, page: fond(c.closest('section')), bord: getComputedStyle(c).borderTopWidth }; });
  assert.notEqual(r.carte, r.page, 'fond de carte distinct'); assert.equal(r.bord, '1px');
  await p.context().close();
});
