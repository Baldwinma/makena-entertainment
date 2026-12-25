// Page destination : les packages passent avant les billets à l'unité ; pass au choix → sélecteur (soirées et quantités
// dans la limite du pass, maquette festival v4), pass tout compris → panier direct.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

/* disponibilités simulées : Golden Hour en Early Bird (Community Release épuisée), soirées à 15 € */
const palier = (id, name, amount, o = {}) => ({ id, name, amount, currency: 'eur', soldOut: false, lowInventory: false, active: false, ...o });
const DISPO = { events: [
  { ticketId: 'pt27_pass_3', soldOut: false, tiers: [palier('pass_r1', 'Community Release', 3900, { soldOut: true }), palier('pass_r2', 'Early Bird', 4900, { active: true }), palier('pass_r3', 'First Release', 6500)] },
  { ticketId: 'pt27_pass_5', soldOut: false, tiers: [palier('pass_r1', 'Community Release', 5900, { active: true, lowInventory: true }), palier('pass_r2', 'Early Bird', 7900)] },
  { ticketId: 'pt27_pass_all', soldOut: false, tiers: [palier('pass_r1', 'Community Release', 14900, { active: true }), palier('pass_r2', 'Early Bird', 19900)] },
  ...['welcome_party', 'red_flag_party', 'closing_night', 'sunday_funday'].map(s => ({ ticketId: 'pt27_' + s, soldOut: false, tiers: [palier('tier_1', 'Community Release', 1500, { active: true })] })),
].map(v => ({ ...v, activeTier: v.tiers.find(t => t.active) || null })) };

const page = async ({ w = 375, h = 812, ...o } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DISPO) }));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/portimao', { waitUntil: 'load' }); return p;
};
const panier = p => p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]'));

test('rendu : section Packages avant le programme, trois pass nommés, prix comparé aux billets seuls', async () => {
  const h = await rendu('/portimao');
  const i = h.indexOf('id="passes"'), j = h.indexOf('id="programme"');
  assert.ok(i > 0 && i < j, 'packages avant les billets à l’unité');
  for (const n of ['3X Access Pass', 'Elite Pass', 'VIP Infinite Pass', 'The Flex Trio', 'The Squad or Marathon', 'The God Mode']) assert.ok(h.includes(n), n);
  assert.match(h, /data-pass="pt27_pass_3"[^>]*data-nombre="3"/);
  assert.match(h, /data-pass="pt27_pass_all"[^>]*data-nombre="0"/);
  assert.match(h, /€39/);
  assert.match(h, /<s>€\d+<\/s> in single tickets/, 'comparaison aux billets seuls');
  assert.match(h, /href="#passes"/, 'le haut de page mène aux packages');
});

test('schéma : packages modifiables dans l’admin (billet, nom, accroche, avantages, étiquette)', () => {
  const pk = MODELES.festival.schema.find(c => c.cle === 'packages');
  assert.ok(pk && pk.type === 'groupe');
  const l = pk.champs.find(c => c.cle === 'liste');
  assert.deepEqual(l.champs.map(c => c.cle), ['billet_id', 'nom', 'accroche', 'avantages', 'etiquette', 'vedette', 'palette']);
});

test('prix vivants : release en cours, release suivante, économie face aux billets seuls', async () => {
  const p = await page();
  const c = p.locator('[data-pass="pt27_pass_3"]');
  await c.locator('.pk-ph li.now').waitFor();
  assert.equal((await c.locator('.pk-rel').textContent()).trim(), '', 'le nom de la release n’est plus répété : l’échelle le montre');
  assert.match(await c.locator('.pk-px').textContent(), /€49/);
  assert.equal(await c.locator('.pk-ph li[data-t]').count(), 6, 'six releases connues');
  assert.equal(await c.locator('.pk-ph li.done').count(), 1, 'Community Release passée');
  assert.match(await c.locator('.pk-ph li.now').textContent(), /Early Bird.*€49/);
  assert.match(await c.locator('.pk-ph li.now + li').textContent(), /€65/);
  assert.equal(await c.locator('.pk-nx').count(), 0, 'le prix suivant n’est plus répété hors de l’échelle');
  assert.match(await p.locator('[data-pass="pt27_pass_5"] .pk-rel').textContent(), /few tickets left/i);
  assert.match(await p.locator('[data-pass="pt27_pass_all"] .pk-cmp').textContent(), /single tickets/i);
  assert.deepEqual(p.errs, []);
});

test('sélecteur : plusieurs billets pour une même soirée, jamais plus que le pass, puis panier', async () => {
  const p = await page();
  await p.locator('[data-pass="pt27_pass_3"] .pk-ch').click();
  const d = p.locator('#pk-sheet');
  await d.waitFor({ state: 'visible' });
  const plus = id => d.locator(`.pk-o[data-e="${id}"] .pk-pl`);
  await plus('pt27_welcome_party').click(); await plus('pt27_welcome_party').click();
  assert.equal(await d.locator('.pk-ok').isDisabled(), true, '2 / 3 : pas encore');
  await plus('pt27_red_flag_party').click();
  assert.match(await d.locator('.pk-n').textContent(), /3 \/ 3/);
  await plus('pt27_closing_night').click({ force: true }); // aria-disabled : le clic reste possible et explique
  assert.match(await d.locator('.pk-st').textContent(), /remove one/i, 'plein : message, rien n’est ajouté');
  assert.equal(await d.locator('.pk-o[data-e="pt27_closing_night"] output').textContent(), '0');
  await d.locator('.pk-ok').click();
  await d.waitFor({ state: 'hidden' });
  await p.waitForFunction(() => (JSON.parse(localStorage.getItem('makena_cart') || '[]')).length === 1);
  const [l] = await panier(p);
  assert.equal(l.ticketId, 'pt27_pass_3');
  assert.deepEqual(l.events, ['pt27_welcome_party', 'pt27_welcome_party', 'pt27_red_flag_party']);
  assert.equal(l.price, 4900, 'prix de la release en cours');
  assert.match(await p.locator('[data-pass="pt27_pass_3"] .pk-sn').textContent(), /Welcome Party ×2/);
  assert.deepEqual(p.errs, []);
});

test('pass tout compris : ajouté au panier en un geste', async () => {
  const p = await page({ w: 1280, h: 900 });
  await p.locator('[data-pass="pt27_pass_all"] .pk-add').click();
  await p.waitForFunction(() => (JSON.parse(localStorage.getItem('makena_cart') || '[]')).length === 1);
  assert.equal((await panier(p))[0].ticketId, 'pt27_pass_all');
  assert.deepEqual(p.errs, []);
});

test('mise en page : rien ne déborde à 320, 375 et 1280 ; cartes côte à côte sur PC ; cibles de 44 px', async () => {
  for (const w of [320, 375, 1280]) {
    const p = await page({ w, h: 900 });
    const r = await p.evaluate(() => {
      const cs = [...document.querySelectorAll('.pk-c')];
      const bt = [...document.querySelectorAll('#passes button')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect().height);
      return { ov: document.documentElement.scrollWidth - innerWidth, tops: new Set(cs.map(c => c.offsetTop)).size, n: cs.length, bt: Math.min(...bt) };
    });
    assert.ok(r.ov <= 0, `${w} : déborde de ${r.ov}px`);
    assert.equal(r.n, 3);
    if (w === 1280) assert.equal(r.tops, 1, 'trois cartes sur une ligne');
    assert.ok(r.bt >= 44, `${w} : bouton de ${r.bt}px`);
    assert.deepEqual(p.errs, []);
  }
});

test('feuille épurée : au repos un seul « + » par soirée ; une fois choisie, − compteur + ; progression en haut', async () => {
  const p = await page();
  await p.locator('[data-pass="pt27_pass_3"] .pk-ch').click();
  const d = p.locator('#pk-sheet'); await d.waitFor({ state: 'visible' });
  const vis = sel => d.locator(sel).evaluateAll(l => l.filter(x => x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden').length);
  const o = '.pk-o[data-e="pt27_red_flag_party"]';
  assert.equal(await vis(`${o} .pk-mi`), 0, 'pas de « − » au repos');
  assert.equal(await vis(`${o} output`), 0, 'pas de « 0 » au repos');
  assert.equal(await d.locator('.pk-prog i').count(), 3);
  await d.locator(`${o} .pk-pl`).click();
  assert.equal(await vis(`${o} .pk-mi`), 1);
  assert.equal(await vis(`${o} output`), 1);
  assert.equal(await d.locator('.pk-prog i.on').count(), 1);
  assert.equal(await d.locator('.pk-dt').count(), 0, 'plus de pastilles de couleur');
  const r = await d.evaluate(el => [...el.querySelectorAll('.pk-pl')].filter(x => x.offsetParent).map(x => getComputedStyle(x).backgroundColor));
  assert.ok(r.filter(c => c === 'rgb(26, 20, 16)').length <= 1, 'plus de rangée de gros boutons noirs');
  assert.deepEqual(p.errs, []);
});

test('Elite Pass mis en avant : une seule carte vedette, étiquette, ligne FOMO', async () => {
  const h = await rendu('/portimao');
  assert.equal((h.match(/pk-top/g) || []).length, 1, 'une seule vedette');
  assert.match(h, /class="pk-c pk-orange pk-top"[^>]*data-pass="pt27_pass_5"/);
  assert.match(h, /Most chosen/);
  assert.match(h, /class="pk-fomo[^"]*"[^>]*>[^<]*<i[^>]*><\/i>[^<]*Prices rise/);
});

test('feuille : une soirée choisie se détache nettement (cadre orange, coche)', async () => {
  const p = await page();
  await p.locator('[data-pass="pt27_pass_3"] .pk-ch').click();
  const d = p.locator('#pk-sheet'); await d.waitFor({ state: 'visible' });
  await d.locator('.pk-o[data-e="pt27_red_flag_party"] .pk-pl').click();
  const st = await d.locator('.pk-o.on').evaluate(o => ({ sh: getComputedStyle(o).boxShadow, ck: getComputedStyle(o.querySelector('.pk-ot b'), '::before').content }));
  assert.match(st.sh, /inset/, 'cadre');
  assert.notEqual(st.ck, 'none', 'coche devant le nom');
  assert.deepEqual(p.errs, []);
});

test('rendu : échelle des releases sans quantités, lisible sans script', async () => {
  const h = await rendu('/portimao');
  const m = h.match(/data-pass="pt27_pass_3"[\s\S]*?<ol class="pk-ph"[^>]*>([\s\S]*?)<\/ol>/);
  assert.ok(m, 'échelle présente');
  for (const x of ['Community', 'Early Bird', 'Final', '€39', '€49', '€129']) assert.ok(m[1].includes(x), x);
  assert.doesNotMatch(m[1], /left|spots|\b10\b/i, 'jamais de quantités');
});

test('mobile : pass côte à côte à faire glisser, ouverture sur la carte vedette', async () => {
  const p = await page();
  const r = await p.evaluate(() => {
    const g = document.querySelector('.pk-g'), cs = [...g.querySelectorAll('.pk-c')], top = g.querySelector('.pk-top').getBoundingClientRect();
    return { tops: new Set(cs.map(c => c.offsetTop)).size, glisse: g.scrollWidth > g.clientWidth, snap: getComputedStyle(g).scrollSnapType, vis: top.left >= 0 && top.right <= innerWidth + 1, ov: document.documentElement.scrollWidth - innerWidth };
  });
  assert.equal(r.tops, 1, 'sur une ligne');
  assert.ok(r.glisse, 'défilement horizontal');
  assert.match(r.snap, /x/);
  assert.ok(r.vis, 'Elite visible à l’arrivée');
  assert.ok(r.ov <= 0);
  assert.deepEqual(p.errs, []);
});

test('cartes compactes : nom et alias sur une ligne, prix comparé sur la même ligne, releases sur une ligne', async () => {
  for (const w of [375, 1280]) {
    const p = await page({ w, h: 900 });
    await p.locator('[data-pass="pt27_pass_3"] .pk-ph li.now').waitFor();
    const r = await p.evaluate(() => [...document.querySelectorAll('.pk-c')].map(c => {
      const ligne = sel => { const l = [...c.querySelectorAll(sel)].filter(e => e.offsetParent); return new Set(l.map(e => Math.round(e.getBoundingClientRect().top))).size; };
      const nm = c.querySelector('.pk-nm').getBoundingClientRect(), al = c.querySelector('.pk-al').getBoundingClientRect();
      const px = c.querySelector('.pk-px b').getBoundingClientRect(), pp = c.querySelector('.pk-cmp').getBoundingClientRect();
      const ph = [...c.querySelectorAll('.pk-ph li[data-t]')].filter(e => e.offsetParent);
      return { id: c.dataset.pass, nw: nm.width, alias: Math.abs((nm.top + nm.bottom) / 2 - (al.top + al.bottom) / 2) < nm.height / 2 && al.left > nm.left,
        prix: c.querySelector('.pk-cmp').hidden || (pp.left > px.right - 1 && pp.top < px.bottom), phases: ph.length, lignes: ligne('.pk-ph li'), now: ph.some(e => e.classList.contains('now')),
        petit: Math.min(...ph.map(e => parseFloat(getComputedStyle(e).fontSize))), coupe: ph.some(e => [...e.children].some(x => x.scrollWidth > x.clientWidth + 1)) };
    }));
    for (const x of r) {
      assert.ok(x.nw > 60, `${w} ${x.id} : nom visible (${x.nw}px)`);
      assert.ok(x.alias, `${w} ${x.id} : alias à côté du nom`);
      assert.ok(x.prix, `${w} ${x.id} : comparaison à côté du prix`);
      assert.equal(x.lignes, 1, `${w} ${x.id} : releases sur une ligne`);
      assert.ok(x.phases >= 2 && x.phases <= 5, `${w} ${x.id} : ${x.phases} phases`);
      assert.ok(x.petit >= 12);
      assert.ok(!x.coupe, `${w} ${x.id} : noms de phases en entier`);
    }
    assert.ok(r.find(x => x.id === 'pt27_pass_3').now, 'la release en cours reste visible');
    assert.deepEqual(p.errs, []);
  }
});

test('cartes : chaque avantage et le message d’urgence sur une ligne, sous-titre discret', async () => {
  for (const w of [375, 1280]) {
    const p = await page({ w, h: 900 });
    const r = await p.evaluate(() => {
      const une = el => { const cs = getComputedStyle(el); const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5; return el.getBoundingClientRect().height < lh * 1.5 && el.scrollWidth <= el.clientWidth + 1; };
      const li = [...document.querySelectorAll('.pk-li li')];
      const fo = document.querySelector('.pk-fomo'), ct = getComputedStyle(document.querySelector('.pk-ct'));
      return { li: li.filter(x => !une(x)).map(x => x.textContent), taille: Math.min(...li.map(x => parseFloat(getComputedStyle(x).fontSize))),
        fomo: une(fo), fomoT: parseFloat(getComputedStyle(fo).fontSize), ct: { t: parseFloat(ct.fontSize), maj: ct.textTransform, esp: parseFloat(ct.letterSpacing) || 0 } };
    });
    assert.deepEqual(r.li, [], `${w} : avantages sur plusieurs lignes`);
    assert.ok(r.taille >= 12);
    assert.ok(r.fomo, `${w} : message d’urgence sur une ligne`);
    assert.ok(r.fomoT >= 12);
    assert.ok(r.ct.t >= 12 && r.ct.maj === 'none' && r.ct.esp <= 0.5, `${w} : sous-titre discret ${JSON.stringify(r.ct)}`);
    assert.deepEqual(p.errs, []);
  }
});

test('palette de carte réglable (admin) : VIP en or, cadre doré', async () => {
  const ch = MODELES.festival.schema.find(c => c.cle === 'packages').champs.find(c => c.cle === 'liste').champs.find(c => c.cle === 'palette');
  assert.ok(ch && ch.type === 'choix' && ch.valeurs.includes('or') && ch.valeurs.includes('standard') && ch.valeurs.includes('bleu') && ch.valeurs.includes('orange'), 'champ palette');
  const h = await rendu('/portimao');
  assert.match(h, /class="pk-c pk-or"[^>]*data-pass="pt27_pass_all"/);
  const p = await page({ w: 1280, h: 900 });
  const r = await p.evaluate(() => { const c = document.querySelector('[data-pass="pt27_pass_all"]'), s = document.querySelector('[data-pass="pt27_pass_3"]');
    return { or: getComputedStyle(c, '::before').boxShadow, std: getComputedStyle(s, '::before').boxShadow, fond: getComputedStyle(c, '::before').backgroundImage,tag: getComputedStyle(c.querySelector('.pk-tag')).backgroundImage }; });
  assert.notEqual(r.or, r.std, 'cadre différent');
  assert.match(r.fond, /gradient/, 'fond doré');
  assert.match(r.tag, /gradient/, 'étiquette dorée');
  assert.deepEqual(p.errs, []);
});

test('releases des pass : la release en cours prend la couleur du pass (bleu, orange), dans les deux thèmes ; le pass doré garde la sienne', async () => {
  for (const scheme of ['light', 'dark']) {
    const p = await page({ w: 1280, h: 900, colorScheme: scheme });
    await p.locator('[data-pass="pt27_pass_3"] .pk-ph li.now').waitFor();
    const r = await p.evaluate(() => {
      return { cartes: [...document.querySelectorAll('.pk-c')].map(c => ({ id: c.dataset.pass, or: c.classList.contains('pk-or'), now: c.querySelector('.pk-ph li.now') && getComputedStyle(c.querySelector('.pk-ph li.now')).backgroundColor,
        autres: [...c.querySelectorAll('.pk-ph li[data-t]:not(.now)')].filter(e => e.offsetParent).map(e => getComputedStyle(e).backgroundColor) })) };
    });
    const attendu = { pt27_pass_3: 'rgb(16, 181, 176)', pt27_pass_5: 'rgb(255, 138, 31)' };
    const normales = r.cartes.filter(c => !c.or && c.now);
    assert.ok(normales.length >= 2);
    for (const c of normales) assert.equal(c.now, attendu[c.id], `${scheme} : release en cours ${c.now}`);
    for (const c of r.cartes.filter(c => !c.or)) assert.equal(new Set(c.autres).size <= 1, true, 'autres phases d’une même teinte');
    assert.ok(new Set(r.cartes.filter(c => !c.or).flatMap(c => c.autres)).size <= 1, 'mêmes phases d’un pass à l’autre');
    const or = r.cartes.find(c => c.or && c.now);
    if (or) assert.ok(!Object.values(attendu).includes(or.now), 'le pass doré garde son or');
  }
});

test('cases de release des pass (y compris le doré) : ni contour ni halo, en clair et en sombre', async () => {
  for (const scheme of ['light', 'dark']) {
    const p = await page({ w: 1280, h: 900, colorScheme: scheme });
    await p.locator('[data-pass="pt27_pass_3"] .pk-ph li.now').waitFor();
    const r = await p.evaluate(() => [...document.querySelectorAll('.pk-ph li')].filter(e => e.offsetParent).map(e => { const s = getComputedStyle(e); return { t: e.textContent.trim().slice(0, 20), sh: s.boxShadow, bw: s.borderTopWidth }; }));
    assert.ok(r.length >= 4);
    for (const c of r) { assert.equal(c.sh, 'none', `${scheme} ${c.t}`); assert.equal(c.bw, '0px', `${scheme} ${c.t}`); }
  }
});

test('bouton animé : seulement celui de la carte à l’écran (favori d’abord), sur PC celui de la carte survolée', async () => {
  const animes = p => p.evaluate(() => [...document.querySelectorAll('#passes .pk-c')].filter(c => [...c.querySelectorAll('.pk-stub .mk-btn')].some(b => ['', '::before'].some(x => getComputedStyle(b, x || null).animationName !== 'none'))).map(c => c.dataset.pass));
  const attendre = (p, id) => p.waitForFunction(id => { const v = [...document.querySelectorAll('#passes .pk-vue')]; return id ? v.length === 1 && v[0].dataset.pass === id : !v.length; }, id, { timeout: 5000 });
  const tel = await page({ w: 390, h: 844, reducedMotion: 'no-preference' });
  await tel.evaluate(() => scrollTo(0, 0)); await attendre(tel, null); /* carte hors de l'écran : rien ne bouge */
  for (const id of ['pt27_pass_5', 'pt27_pass_all', 'pt27_pass_3']) {
    if (id === 'pt27_pass_5') await tel.evaluate(() => document.querySelector('#passes .pk-g').scrollIntoView({ block: 'center', behavior: 'instant' }));
    else await tel.locator(`[data-pass="${id}"]`).evaluate(c => { const g = c.parentElement; g.scrollTo({ left: c.offsetLeft - (g.clientWidth - c.offsetWidth) / 2, behavior: 'instant' }); });
    await attendre(tel, id); assert.deepEqual(await animes(tel), [id]);
  }
  const pc = await page({ w: 1280, h: 900, reducedMotion: 'no-preference' });
  await pc.evaluate(() => document.querySelector('#passes .pk-g').scrollIntoView({ block: 'center', behavior: 'instant' }));
  await attendre(pc, 'pt27_pass_5');
  await pc.locator('[data-pass="pt27_pass_all"] .pk-nm').hover(); await attendre(pc, 'pt27_pass_all');
  await pc.mouse.move(2, 2); await attendre(pc, 'pt27_pass_5'); assert.deepEqual(await animes(pc), ['pt27_pass_5']);
});

test('bouton animé : l’onde pour 3X et Elite, l’or liquide et ses étincelles pour le VIP ; rien en mouvement réduit', async () => {
  const lire = (p, id) => p.evaluate(id => { const c = document.querySelector(`[data-pass="${id}"]`), b = c.querySelector('.pk-stub .mk-btn:not([hidden])'); c.classList.add('pk-vue');
    const r = { bouton: getComputedStyle(b).animationName, fond: getComputedStyle(b, '::before').animationName, et: [...c.querySelectorAll('.pk-et svg')].map(s => getComputedStyle(s).animationName) }; return r; }, id);
  const p = await page({ reducedMotion: 'no-preference' });
  for (const id of ['pt27_pass_3', 'pt27_pass_5']) assert.deepEqual(await lire(p, id), { bouton: 'pk-pression', fond: 'pk-onde', et: [] });
  assert.deepEqual(await lire(p, 'pt27_pass_all'), { bouton: 'none', fond: 'pk-or-coule, pk-or-vient', et: ['pk-etincelle', 'pk-etincelle', 'pk-etincelle'] });
  const calme = await page({ reducedMotion: 'reduce' });
  for (const id of ['pt27_pass_3', 'pt27_pass_all']) { const r = await lire(calme, id); assert.equal(r.bouton, 'none'); assert.equal(r.fond, 'none'); assert.ok(r.et.every(x => x === 'none')); }
});
