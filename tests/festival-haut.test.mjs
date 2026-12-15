// Haut de la page destination : dates et lieu en carte d'embarquement, titre stylé depuis l'admin,
// preuve sociale mise en avant, compte à rebours avec secondes animées, pas de grand vide avant les pass.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (chemin = '/afronation', { w = 375, h = 812, ...o } = {}) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + chemin, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready); return p; };

test('carte d’embarquement : dates, lieu et année, sur toute la largeur et compacte', async () => {
  for (const w of [320, 375, 1280]) {
    const p = await page('/afronation', { w });
    const r = await p.evaluate(() => {
      const c = document.querySelector('#top .fs-bp'), q = c.getBoundingClientRect();
      return {
        w: q.width, h: q.height, col: (cs => c.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))(getComputedStyle(c.parentElement)), texte: c.textContent.replace(/\s+/g, ' ').trim(), nom: c.getAttribute('aria-label'),
        dates: [...c.querySelectorAll('.fs-bp-d b')].map(x => x.textContent.trim()), mentions: [...c.querySelectorAll('.fs-bp-d small')].map(x => x.textContent.trim()),
        lieu: c.querySelector('.fs-bp-o>span:not(.fs-bp-pin)').textContent.trim(), an: c.querySelector('.fs-bp-a').textContent.trim(), jours: (c.querySelector('.fs-bp-n') || {}).textContent, avion: !!c.querySelector('.fs-bp-l svg'), pin: !!c.querySelector('.fs-bp-o .fs-bp-pin svg'),
        petits: [...c.querySelectorAll('*')].filter(x => x.children.length === 0 && x.textContent.trim() && parseFloat(getComputedStyle(x).fontSize) < 12).length,
        deborde: [c, ...c.querySelectorAll('*')].filter(x => x.scrollWidth > x.clientWidth + 1 && !x.closest('svg')).map(x => x.className),
        ecran: q.left >= 0 && q.right <= innerWidth, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        quand: document.querySelectorAll('#top .fs-quand').length,
      };
    });
    assert.deepEqual(r.dates, ['Sat 5 Jun', 'Sun 13 Jun'], String(w));
    assert.deepEqual(r.mentions, ['First party', 'Last party']);
    assert.equal(r.lieu, 'Portimão, Portugal'); assert.equal(r.an, '2027'); assert.equal(r.jours, '9 days'); assert.ok(!r.avion, 'plus d’avion'); assert.ok(r.pin, 'épingle en pastille');
    assert.match(r.nom, /Jun 5–13, 2027/);
    assert.ok(Math.abs(r.w - r.col) <= 1, `${w} : ${r.w}px pour une colonne de ${r.col}px`);
    assert.ok(r.h <= 100, `${w} : haute de ${r.h}px`);
    assert.equal(r.petits, 0, `${w} : texte sous 12px`);
    assert.deepEqual(r.deborde, [], String(w));
    assert.ok(r.ecran && r.page, `${w} : déborde de l’écran`);
    assert.equal(r.quand, 0, 'l’ancienne ligne de date a disparu');
    assert.deepEqual(p.errs, []);
  }
});

test('carte d’embarquement : sombre sur thème clair, sombre aussi sur thème sombre (A4)', async () => {
  const fond = async o => (await page('/afronation', o)).$eval('#top .fs-bp', el => getComputedStyle(el).backgroundColor);
  assert.equal(await fond({ colorScheme: 'light' }), 'rgb(26, 20, 16)');
  assert.equal(await fond({ colorScheme: 'dark' }), 'rgb(21, 21, 21)'); // Halo : noirs neutres
});

test('carte d’embarquement : l’épingle du lieu pulse doucement, pas en mouvement réduit', async () => {
  const anim = async o => (await page('/afronation', o)).$eval('#top .fs-bp-pin', el => getComputedStyle(el, '::after').animationName);
  assert.notEqual(await anim({}), 'none');
  assert.equal(await anim({ reducedMotion: 'reduce' }), 'none');
});

test('carte d’embarquement : un seul jour quand début et fin sont identiques', async () => {
  const { haut } = await import('../netlify/functions/lib/site/modeles/festival.mjs').then(m => ({ haut: m.embarquement }));
  const h = haut({ debut: '2027-06-05', fin: '2027-06-05', ville: 'Paris', pays: 'France' });
  assert.equal((h.match(/class="fs-bp-d"/g) || []).length, 1);
  assert.match(h, /Sat 5 Jun/); assert.doesNotMatch(h, /fs-bp-l/);
});

test('titre : mots en petit et mots en couleur réglés dans l’admin', async () => {
  const p = await page();
  const r = await p.evaluate(() => {
    const h = document.querySelector('#top h1'), pt = h.querySelector('.fs-t-p'), co = h.querySelector('.fs-t-c'), fs = x => parseFloat(getComputedStyle(x).fontSize);
    return { texte: h.textContent.replace(/\s+/g, ' ').trim(), petit: pt && pt.textContent, coul: co && co.textContent, ratio: pt && fs(pt) / fs(h), c1: getComputedStyle(h).color, c2: co && getComputedStyle(co).color, mini: pt && fs(pt), une: h.scrollWidth <= h.clientWidth + 1, title: document.title };
  });
  assert.equal(r.texte, 'Makena returns to Portimão');
  assert.equal(r.petit, 'returns to'); assert.equal(r.coul, 'Portimão');
  assert.ok(r.ratio < 0.8 && r.mini >= 12, `petit : ${r.ratio} / ${r.mini}px`);
  assert.notEqual(r.c1, r.c2);
  assert.ok(r.une, 'le titre tient sur une ligne');
  assert.doesNotMatch(r.title, /</);
  const html = await rendu('/afro-plus-dc');
  assert.doesNotMatch(html.match(/<h1>[\s\S]*?<\/h1>/)[0], /fs-t-/);
});

test('titre : les réglages vides ou absents du titre ne cassent rien', async () => {
  const { titreStyle } = await import('../netlify/functions/lib/site/modeles/festival.mjs');
  assert.equal(titreStyle({ titre: 'A <b> C' }), 'A &lt;b&gt; C');
  assert.equal(titreStyle({ titre: 'Makena returns', titre_petit: 'nope', titre_couleur: '' }), 'Makena returns');
  assert.equal(titreStyle({ titre: 'Makena returns to X', titre_petit: 'returns to', titre_couleur: 'makena, X' }), '<span class="fs-t-c">Makena</span> <span class="fs-t-p">returns to</span> <span class="fs-t-c">X</span>');
});

test('preuve sociale : chiffre agrandi passé au surligneur, phrase simple en deux tons', async () => {
  for (const w of [320, 375, 1280]) {
    const p = await page('/afronation', { w });
    const r = await p.$eval('#top .fs-fomo', el => {
      const n = el.querySelector('b'), c = getComputedStyle(n), s = el.querySelector('.fs-fomo-s');
      return { n: n.textContent, fs: parseFloat(c.fontSize), tfs: parseFloat(getComputedStyle(el).fontSize), fond: c.backgroundImage, bord: getComputedStyle(el).borderLeftWidth, h: el.getBoundingClientRect().height, ok: el.scrollWidth <= el.clientWidth + 1, texte: el.textContent.replace(/\s+/g, ' ').trim(), suite: s && s.textContent.trim(), deux: s && getComputedStyle(s).color !== getComputedStyle(el).color };
    });
    assert.equal(r.n, '10K+ people'); assert.ok(r.fs >= 24 && r.fs > r.tfs * 1.35, `chiffre ${r.fs}px pour un texte de ${r.tfs}px`);
    assert.match(r.fond, /gradient/, 'surligneur derrière le chiffre');
    assert.ok(r.tfs >= 15); assert.ok(r.ok); assert.ok(r.h <= 124, `${w} : ${r.h}px de haut`);
    assert.equal(r.texte, '10K+ people partied with us last year. This year, be in the videos, not watching them.');
    assert.equal(r.suite, 'This year, be in the videos, not watching them.'); assert.ok(r.deux, 'seconde phrase dans un autre ton');
  }
  assert.doesNotMatch(await rendu('/afro-plus-dc'), /class="fs-fomo"/);
});

test('preuve sociale : le surligneur glisse à l’arrivée, pas en mouvement réduit', async () => {
  const anim = async o => (await page('/afronation', o)).$eval('#top .fs-fomo b', el => getComputedStyle(el).animationName);
  assert.notEqual(await anim({}), 'none');
  assert.equal(await anim({ reducedMotion: 'reduce' }), 'none');
});

test('compte à rebours : secondes qui défilent, chiffre animé, tient sur une ligne', async () => {
  for (const w of [320, 375]) {
    const p = await page('/afronation', { w });
    await p.waitForFunction(() => !document.querySelector('#top .fs-cd').hidden);
    const s = () => p.textContent('#top .fs-cd [data-u="s"]');
    const a = await s(); await p.waitForFunction(v => document.querySelector('#top .fs-cd [data-u="s"]').textContent !== v, a, { timeout: 3000 });
    const r = await p.$eval('#top .fs-cd', el => ({ anim: getComputedStyle(el.querySelector('[data-u="s"]')).animationName, tops: new Set([...el.querySelectorAll('.fs-u>span')].map(x => Math.round(x.getBoundingClientRect().top))).size, n: el.querySelectorAll('.fs-u>span').length, ok: el.scrollWidth <= el.clientWidth + 1, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth }));
    assert.notEqual(r.anim, 'none'); assert.equal(r.n, 4); assert.equal(r.tops, 1, `${w} : cases sur une ligne`); assert.ok(r.ok && r.page, `${w} : déborde`);
  }
  const q = await page('/afronation', { reducedMotion: 'reduce' });
  await q.waitForFunction(() => !document.querySelector('#top .fs-cd').hidden);
  await q.waitForTimeout(1200);
  assert.equal(await q.$eval('#top .fs-cd [data-u="s"]', el => getComputedStyle(el).animationName), 'none');
});

test('pas de grand vide entre les boutons du haut et le titre des pass', async () => {
  for (const [w, max] of [[375, 52], [1280, 52]]) {
    const p = await page('/afronation', { w, reducedMotion: 'reduce' }); /* sans animation : la mesure ne dépend pas d'une apparition en cours */
    const vide = await p.evaluate(() => document.querySelector('#passes h2').getBoundingClientRect().top - document.querySelector('#top .fs-bt').getBoundingClientRect().bottom);
    assert.ok(vide <= max && vide >= 24, `${w} : ${vide}px`);
  }
});

test('plus de surtitre « Makena presents » au-dessus du titre : destination, soirée, voyage', async () => {
  for (const chemin of ['/afronation', '/afro-plus-dc', '/events/portimao-2027-welcome-party', '/events/dc-welcome-party', '/afriskii', '/jamaica', '/punta-cana']) {
    const html = await rendu(chemin);
    assert.match(html, /<h1/, chemin);
    assert.doesNotMatch(html, /class="mk-mono fs-k"/, chemin);
    assert.doesNotMatch(html, /Makena presents/, chemin);
  }
  const p = await page();
  const vide = await p.evaluate(() => document.querySelector('#top h1').getBoundingClientRect().top - document.querySelector('#top .fs-ph').getBoundingClientRect().bottom);
  assert.ok(vide <= 14 && vide >= 8, `vide de ${vide}px entre la photo et le titre`);
});

test('haut de page resserré : photo → titre, titre → carte, carte → preuve sociale', async () => {
  for (const w of [375, 1280]) {
    const p = await page('/afronation', { w, reducedMotion: 'reduce' });
    const g = await p.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      return { titre: r('#top h1').top - r('#top .fs-ph').bottom, carte: r('#top .fs-bp').top - r('#top h1').bottom, preuve: r('#top .fs-fomo').top - r('#top .fs-bp').bottom };
    });
    if (w === 375) assert.ok(g.titre >= 8 && g.titre <= 14, `photo → titre ${g.titre}`);
    assert.ok(g.carte >= 6 && g.carte <= 10, `${w} titre → carte ${g.carte}`);
    assert.ok(g.preuve >= 8 && g.preuve <= 12, `${w} carte → preuve ${g.preuve}`);
    await p.context().close();
  }
});

test('page introuvable : la carte du prochain événement avant le bouton de retour', async () => {
  const html = await rendu('/cette-page-n-existe-pas');
  assert.ok(html.indexOf('class="fo-ev"') > 0 && html.indexOf('class="fo-ev"') < html.indexOf('class="pg-bt"'), 'carte avant le bouton');
  for (const w of [375, 1280]) for (const colorScheme of ['light', 'dark']) {
    const p = await page('/cette-page-n-existe-pas', { w, colorScheme });
    await p.waitForFunction(() => !document.querySelector('.fo-ev .fs-cd').hidden);
    const r = await p.evaluate(() => { const c = document.querySelector('.fo-ev'), q = c.getBoundingClientRect(), bt = document.querySelector('.pg-bt').getBoundingClientRect();
      return { fond: getComputedStyle(c).backgroundColor, nom: c.querySelector('.fo-ev-n').textContent, lien: c.querySelector('a.fo-ev-bt').getAttribute('href'), sec: !!c.querySelector('[data-u="s"]'), avant: q.bottom <= bt.top, w: q.width, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth, h1: document.querySelector('h1').textContent }; });
    assert.equal(r.fond, colorScheme === 'light' ? 'rgb(26, 20, 16)' : 'rgb(244, 237, 226)');
    assert.equal(r.nom, 'Makena returns to Portimão'); assert.equal(r.lien, '/afronation'); assert.ok(r.sec && r.avant && r.page);
    assert.ok(r.w <= 560, `carte large de ${r.w}px`);
    assert.equal(r.h1, 'This page left the party.');
    assert.deepEqual(p.errs, []);
  }
});
