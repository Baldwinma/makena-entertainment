// Page Cart (A2) : s'ouvre comme le menu (la page recule, le panneau arrive à droite) en gardant ses couleurs ;
// propositions liées au contenu du panier (même destination, même devise, sans doublon ni soirée déjà couverte par un pass),
// propositions quand le panier est vide, pass suggéré à partir de 2 soirées, bouton de paiement animé qui valide au glisser.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
import offres from '../netlify/functions/offres.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

const MAINTENANT = new Date('2026-12-11T12:00:00Z');
let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: MAINTENANT }); /* Portimão annoncé dans le dépôt : servi en vente, comme par le serveur de test */ });
after(async () => { await b.close(); srv.close(); });

const ligne = (id, quantity = 1, x = {}) => { const s = OFFRES.soirees.find(o => o.id === id) || OFFRES.passes.find(o => o.id === id);
  return { ticketId: id, quantity, name: s.nom, price: s.prix, currency: s.devise, ...x }; };
const page = async ({ w = 375, h = 812, cart = [], chemin = '/portimao', ...o } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"events":[]}' }));
  ctx.posts = [];
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { ctx.posts.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"test"}' }); });
  await ctx.addInitScript(c => { if (!sessionStorage.getItem('pose')) { localStorage.setItem('makena_cart', JSON.stringify(c)); sessionStorage.setItem('pose', '1'); } }, cart);
  const p = await ctx.newPage(); p.ctx = ctx; p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' });
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.locator('.cart-panel--open').waitFor();
  await p.waitForTimeout(700);
  return p;
};
const panier = p => p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]'));

test('offres : soirées à venir en vente (catalogue), rattachées à leur destination ; pass des destinations en vente', async () => {
  assert.ok(OFFRES.soirees.length >= 10);
  const w = OFFRES.soirees.find(o => o.id === 'pt27_welcome_party');
  assert.equal(w.groupe, '/portimao'); assert.equal(w.devise, 'eur'); assert.ok(w.prix > 0); assert.match(w.href, /^\//); assert.match(w.quand, /Jun/);
  assert.ok(OFFRES.soirees.every(o => o.date >= '2026-12-11'), 'aucune soirée passée');
  assert.deepEqual(OFFRES.soirees.map(o => o.date), OFFRES.soirees.map(o => o.date).slice().sort(), 'les plus proches d’abord');
  const p3 = OFFRES.passes.find(o => o.id === 'pt27_pass_3');
  assert.equal(p3.groupe, '/portimao'); assert.equal(p3.href, '/portimao#passes'); assert.equal(p3.nombre, 3);
  assert.ok(OFFRES.passes.find(o => o.id === 'pt27_pass_all').soirees.includes('pt27_welcome_party'));
  const r = await offres(new Request('https://x/.netlify/functions/offres'), {}, enVente);
  assert.equal(r.status, 200); assert.match(r.headers.get('netlify-cdn-cache-control'), /s-maxage/);
  assert.ok((await r.json()).soirees.length >= 10);
});

for (const w of [375, 1280]) test(`${w} px : le panier s'ouvre comme le menu, en gardant ses couleurs`, async () => {
  const p = await page({ w, cart: [ligne('pt27_welcome_party')] });
  const r = await p.evaluate(() => { const pn = document.querySelector('.cart-panel'), pg = document.getElementById('mk-page'), a = pn.getBoundingClientRect();
    return { on: document.documentElement.classList.contains('mk-cart-on'), tr: getComputedStyle(pg).transform, l: a.left, wd: a.width, vw: innerWidth, bg: getComputedStyle(pn).backgroundColor,
      ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, titre: pn.querySelector('.cart-panel__title').getBoundingClientRect().height,
      petits: [...pn.querySelectorAll('button, a')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 44).map(x => x.className) }; });
  assert.ok(r.on, 'page reculée comme pour le menu');
  if (w >= 768) { assert.notEqual(r.tr, 'none', 'la page devient une carte'); assert.ok(r.wd < r.vw * .7, 'le panneau occupe la droite'); }
  assert.ok(Math.abs(r.l + r.wd - r.vw) <= 1, 'collé à droite');
  assert.notEqual(r.bg, 'rgb(16, 181, 176)', 'pas la couleur du menu');
  assert.ok(r.titre < 40, 'titre sur une ligne');
  assert.equal(r.ov, 0);
  assert.deepEqual(r.petits, [], 'cibles de 44 px');
  await p.click('#makena-cart-close');
  await p.waitForFunction(() => !document.documentElement.classList.contains('mk-cart-on'));
  assert.deepEqual(p.errs, []);
});

test('propositions liées : même destination, sans doublon, ajout rapide en un geste', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')] });
  const ids = await p.$$eval('.cart-sugg [data-add]', l => l.map(x => x.dataset.add));
  assert.ok(ids.length >= 1 && ids.length <= 3, ids.join());
  assert.ok(!ids.includes('pt27_welcome_party'), 'pas de doublon');
  assert.ok(ids.every(id => id.startsWith('pt27_') && !id.startsWith('pt27_pass')), 'même destination');
  await p.click(`.cart-sugg [data-add="${ids[0]}"]`);
  await p.waitForFunction(id => JSON.parse(localStorage.getItem('makena_cart')).some(i => i.ticketId === id), ids[0]);
  assert.equal((await panier(p)).length, 2);
  assert.ok(!(await p.$$eval('.cart-sugg [data-add]', l => l.map(x => x.dataset.add))).includes(ids[0]), 'l’ajout disparaît des propositions');
  assert.ok(await p.locator('.cart-panel--open').isVisible(), 'le panier reste ouvert');
  assert.deepEqual(p.errs, []);
});

test('deux soirées : offre de pass (Switch) quand elle fait monter le panier ; soirées couvertes par un pass jamais reproposées', async () => {
  let p = await page({ cart: [ligne('pt27_welcome_party'), ligne('pt27_closing_night')] });
  const of = p.locator('.cart-of');
  assert.ok(await of.isVisible());
  assert.match(await of.textContent(), /One more party for €\d+\./);
  assert.equal(await p.locator('.cart-of__b').textContent(), 'Switch to pass');
  p = await page({ cart: [ligne('pt27_pass_all')] });
  const ids = await p.$$eval('.cart-sugg [data-add]', l => l.map(x => x.dataset.add));
  assert.deepEqual(ids.filter(id => OFFRES.passes.find(x => x.id === 'pt27_pass_all').soirees.includes(id)), [], 'déjà dans le pass');
  assert.equal(await p.locator('.cart-of').count(), 0, 'pas de pass proposé à qui en a un');
});

test('panier vide : soirées en vente proposées et lien vers les events', async () => {
  const p = await page({ cart: [] });
  const n = await p.locator('.cart-sugg [data-add]').count();
  assert.ok(n >= 1 && n <= 4, String(n));
  assert.ok(await p.locator('.cart-panel__items a[href="/#events"]').isVisible());
  await p.locator('.cart-sugg [data-add]').first().click();
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('makena_cart') || '[]').length === 1);
  assert.ok(await p.locator('#makena-cart-footer').isVisible(), 'total et paiement apparaissent');
});

test('panier satisfaisant : bouton de paiement animé ; glisser de gauche à droite valide comme un clic', async () => {
  let p = await page({ cart: [ligne('pt27_welcome_party')] });
  assert.equal(await p.locator('#makena-cart-checkout.cart-go--ready').count(), 0, 'un seul billet : pas encore');
  p = await page({ w: 375, cart: [ligne('pt27_welcome_party', 2)] });
  const go = p.locator('#makena-cart-checkout');
  await p.locator('#makena-cart-checkout.cart-go--ready').waitFor();
  assert.notEqual(await go.evaluate(x => getComputedStyle(x, '::after').animationName + getComputedStyle(x).animationName), 'nonenone', 'animé');
  const a = await go.boundingBox();
  assert.equal(await go.locator('.cart-go__f').textContent(), '→', 'la flèche montre le sens');
  assert.match(await p.locator('#makena-cart-aide').textContent(), /Slide right/);
  await p.mouse.move(a.x + 20, a.y + a.height / 2); await p.mouse.down();
  for (let i = 1; i <= 8; i++) await p.mouse.move(a.x + 20 - i * 25, a.y + a.height / 2);
  await p.mouse.up(); await p.waitForTimeout(400);
  assert.equal(p.ctx.posts.length, 0, 'vers la gauche : rien');
  await p.mouse.move(a.x + 20, a.y + a.height / 2); await p.mouse.down();
  for (let i = 1; i <= 8; i++) await p.mouse.move(a.x + 20 + i * 25, a.y + a.height / 2);
  await p.mouse.up();
  await p.waitForFunction(() => true); await p.waitForTimeout(400);
  assert.equal(p.ctx.posts.length, 1, 'le glisser lance le paiement');
  assert.equal(p.ctx.posts[0].items[0].ticketId, 'pt27_welcome_party');
});

test('mouvement réduit : bouton prêt sans animation', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party', 2)], reducedMotion: 'reduce' });
  await p.locator('#makena-cart-checkout.cart-go--ready').waitFor();
  assert.equal(await p.locator('#makena-cart-checkout').evaluate(x => getComputedStyle(x, '::after').animationName + getComputedStyle(x).animationName), 'nonenone');
});

test('textes qui convertissent : propositions et panier vide', async () => {
  let p = await page({ cart: [ligne('pt27_welcome_party')] });
  assert.equal(await p.locator('#cart-sugg-t').textContent(), 'Complete your week');
  p = await page({ cart: [] });
  assert.equal(await p.locator('#cart-sugg-t').textContent(), 'Lock in today’s price');
  assert.match(await p.locator('.cart-panel__empty').textContent(), /^Your night starts here\.Each release sells out, and the next one costs more\.$/);
});

for (const w of [375, 1280]) test(`${w} px : lignes de commande compactes (≤ 96 px de haut), cibles 44 px gardées`, async () => {
  const p = await page({ w, cart: [ligne('pt27_welcome_party'), ligne('pt27_closing_night')] });
  const r = await p.$$eval('.cart-item:not(.cart-item--absent)', l => l.map(e => ({ h: e.getBoundingClientRect().height, b: [...e.querySelectorAll('button')].map(x => Math.min(x.getBoundingClientRect().width, x.getBoundingClientRect().height)) })));
  assert.equal(r.length, 2);
  for (const c of r) { assert.ok(c.h <= 96, `hauteur ${c.h}`); assert.ok(c.b.every(x => x >= 44), c.b.join()); }
});

for (const w of [375, 1280]) test(`${w} px : nom de l'event sur une seule ligne (points de suspension si trop long)`, async () => {
  const p = await page({ w, cart: [ligne('pt27_welcome_party'), ligne('pt27_closing_night')] });
  const r = await p.$$eval('.cart-item:not(.cart-item--absent) .cart-item__name', l => l.map(e => { const s = getComputedStyle(e); return { h: e.getBoundingClientRect().height, lh: parseFloat(s.lineHeight), ws: s.whiteSpace, to: s.textOverflow, t: e.title }; }));
  for (const c of r) { assert.ok(c.h <= c.lh + 1, `deux lignes : ${c.h}`); assert.equal(c.ws, 'nowrap'); assert.equal(c.to, 'ellipsis'); assert.ok(c.t.length > 0, 'nom complet au survol'); }
});

for (const scheme of ['light', 'dark']) test(`lignes de commande sans carte (${scheme}) : talon de billet, gros chiffre de quantité, perforation`, async () => {
  const p = await page({ colorScheme: scheme, cart: [ligne('pt27_welcome_party'), ligne('pt27_closing_night')] });
  const r = await p.$$eval('.cart-item:not(.cart-item--absent)', l => l.map(e => { const s = getComputedStyle(e), q = e.querySelector('.cart-item__qty'), qs = getComputedStyle(q);
    return { bg: s.backgroundColor, sh: s.boxShadow, rad: s.borderTopLeftRadius, fs: parseFloat(qs.fontSize), perfo: qs.borderRightStyle, sep: s.borderBottomStyle, ql: q.getBoundingClientRect().left - e.getBoundingClientRect().left }; }));
  for (const c of r) {
    assert.equal(c.bg, 'rgba(0, 0, 0, 0)', 'pas de fond de carte'); assert.equal(c.sh, 'none'); assert.equal(c.rad, '0px');
    assert.ok(c.fs >= 20, `chiffre ${c.fs}`); assert.match(c.perfo, /dashed|dotted/); assert.ok(c.ql < 12, 'chiffre en tête de ligne');
  }
  assert.match(r[0].sep, /dashed|dotted/, 'séparation perforée entre les lignes');
});

test('titre des propositions : police des titres du site (pas la police machine à écrire), sur une ligne', async () => {
  const p = await page({ cart: [ligne('pt27_welcome_party')] });
  const r = await p.locator('#cart-sugg-t').evaluate(e => { const s = getComputedStyle(e); return { f: s.fontFamily, tt: s.textTransform, h: e.getBoundingClientRect().height, lh: parseFloat(s.lineHeight) }; });
  assert.match(r.f, /Unbounded Titres/); assert.equal(r.tt, 'none'); assert.ok(r.h <= r.lh * 1.2, 'une ligne');
  const prix = await p.locator('.cart-item__price').first().evaluate(e => getComputedStyle(e).fontFamily);
  assert.doesNotMatch(prix, /Mono/);
});

test('1280 px : panneau du panier étroit (≤ 440 px), la page reste la plus grande partie de l’écran', async () => {
  const p = await page({ w: 1280, cart: [ligne('pt27_welcome_party')] });
  const wd = await p.locator('.cart-panel').evaluate(e => e.getBoundingClientRect().width);
  assert.ok(wd <= 440, `largeur ${wd}`);
});

for (const w of [375, 1280]) test(`${w} px : lignes de commande resserrées (≤ 400 px de large, chiffre étroit)`, async () => {
  const p = await page({ w, cart: [ligne('pt27_welcome_party')] });
  const r = await p.locator('.cart-item').first().evaluate(e => ({ w: e.getBoundingClientRect().width, q: e.querySelector('.cart-item__qty').getBoundingClientRect().width }));
  assert.ok(r.w <= 400, `ligne ${r.w}`); assert.ok(r.q <= 40, `chiffre ${r.q}`);
});

for (const w of [375, 1280]) test(`${w} px : propositions en ruban d'affiches entières (2:1, sans carte), défilement horizontal aimanté`, async () => {
  const p = await page({ w, cart: [ligne('pt27_welcome_party')] });
  await p.waitForFunction(() => [...document.querySelectorAll('.cart-s img')].every(i => i.complete));
  await p.waitForFunction(() => !document.querySelector('.cart-s.mk-entre')); /* les affiches arrivent en cascade : mesure une fois posées */
  const r = await p.evaluate(() => { const ul = document.querySelector('.cart-sugg ul'), li = [...ul.children], s = getComputedStyle(ul);
    return { snap: s.scrollSnapType, ox: s.overflowX, tops: li.map(x => Math.round(x.getBoundingClientRect().top)), bg: getComputedStyle(li[0]).backgroundColor, sh: getComputedStyle(li[0]).boxShadow,
      im: li.map(x => { const i = x.querySelector('img'), b = i.getBoundingClientRect(); return { box: b.width / b.height, nat: i.naturalWidth / i.naturalHeight, fit: getComputedStyle(i).objectFit, w: b.width }; }),
      add: li.map(x => { const a = x.querySelector('[data-add]').getBoundingClientRect(), i = x.querySelector('img').getBoundingClientRect(); return a.width >= 44 && a.height >= 44 && a.top >= i.top - 1 && a.bottom <= i.bottom + 1; }),
      ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  assert.match(r.snap, /x/); assert.match(r.ox, /auto|scroll/);
  assert.equal(new Set(r.tops).size, 1, 'sur une même ligne');
  assert.equal(r.bg, 'rgba(0, 0, 0, 0)'); assert.equal(r.sh, 'none');
  for (const i of r.im) { assert.ok(Math.abs(i.box - i.nat) < .05, `affiche entière ${i.box} / ${i.nat}`); assert.ok(i.w >= 160); }
  assert.ok(r.add.every(Boolean), 'bouton + de 44 px posé sur l’affiche');
  assert.equal(r.ov, 0);
});

for (const scheme of ['light', 'dark']) test(`fond autour de la page = fond du panier (${scheme})`, async () => {
  const p = await page({ w: 1280, colorScheme: scheme, cart: [ligne('pt27_welcome_party')] });
  const r = await p.evaluate(() => ({ html: getComputedStyle(document.documentElement).backgroundColor, body: getComputedStyle(document.body).backgroundColor, pn: getComputedStyle(document.querySelector('.cart-panel')).backgroundColor, ft: getComputedStyle(document.querySelector('.cart-panel__footer') || document.body).backgroundColor }));
  assert.ok(r.pn === r.html || r.pn === 'rgba(0, 0, 0, 0)', `panneau ${r.pn} / fond ${r.html}`);
  assert.ok(r.ft === r.html || r.ft === 'rgba(0, 0, 0, 0)', `pied ${r.ft}`);
});
