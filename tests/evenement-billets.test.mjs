// Page d'une soirée en vente : photo au format de la page destination, résumé court (4 lignes max),
// billets choisis sur la page (releases centrées, % vendu seulement, jamais de quantités), total et paiement.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const PAGE = '/events/portimao-2027-all-white-night';
/* forme publique : jamais de stock, seulement la part restante arrondie à 5 % */
const T = (id, nom, montant, cap, rest, extra = {}) => ({ id, name: nom, amount: montant, currency: 'eur', reste: Math.min(100, Math.max(5, Math.round(rest / cap * 20) * 5)), soldOut: rest === 0, lowInventory: false, active: false, ...extra });
/* réponse de ticket-availability simulée : Community et Early Bird épuisées, First Release en cours à 88 % vendue (85 % une fois la part restante arrondie à 5 %) */
const DISPO = { events: [{ ticketId: 'pt27_all_white_night', soldOut: false,
  tiers: [T('tier_1', 'Community Release', 1500, 20, 0), T('tier_2', 'Early Bird', 2000, 30, 0), T('tier_3', 'First Release', 2500, 80, 10, { active: true }),
    T('tier_4', 'Second Release', 3000, 170, 170), T('tier_5', 'Third Release', 4000, 200, 200), T('tier_6', 'Final Release', 5000, 100, 100)],
  activeTier: T('tier_3', 'First Release', 2500, 80, 10, { active: true }) }] };

async function page(w, dispo = DISPO, schema = 'light') {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: schema }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(dispo) }));
  const p = await ctx.newPage(); await p.goto(srv.url + PAGE);
  return { ctx, p };
}

for (const w of [375, 1280]) test(`${w} px : photo au format de l'image (pas de bandes), résumé plus petit sur 4 lignes max`, async () => {
  const { ctx, p } = await page(w);
  await p.waitForFunction(() => document.querySelector('#top .ev-ph img').complete);
  const r = await p.evaluate(() => {
    const ph = document.querySelector('#top .ev-ph'), im = ph.querySelector('img'), a = document.querySelector('#top .fs-accroche');
    const cs = getComputedStyle(a), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5;
    return { boite: ph.getBoundingClientRect().height / ph.getBoundingClientRect().width, image: im.naturalHeight / im.naturalWidth,
      img: im.getBoundingClientRect().height, h: ph.getBoundingClientRect().height, flou: getComputedStyle(ph, '::before').content,
      taille: parseFloat(cs.fontSize), lignes: Math.round(a.scrollHeight > a.clientHeight ? a.clientHeight / lh : a.getBoundingClientRect().height / lh),
      coupe: cs.webkitLineClamp || cs.lineClamp, ov: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  assert.ok(Math.abs(r.boite - r.image) < 0.02, `cadre ${r.boite.toFixed(3)} = image ${r.image.toFixed(3)}`);
  assert.ok(Math.abs(r.img - r.h) <= 2, `image pleine hauteur (${r.img} / ${r.h})`);
  assert.ok(r.flou === 'none' || r.flou === 'normal', 'plus de fond flou autour');
  assert.ok(r.taille >= 15 && r.taille <= 16, `résumé légèrement plus petit (${r.taille})`);
  assert.equal(String(r.coupe), '4', 'résumé coupé à 4 lignes');
  assert.equal(r.ov, 0);
  await ctx.close();
});

for (const w of [375, 1280]) test(`${w} px : billets visibles sous le haut, releases centrées avec la release en cours, % vendu, jamais de quantités`, async () => {
  const { ctx, p } = await page(w);
  await p.waitForSelector('#tickets .ev-rl li.now');
  await p.waitForSelector('#tickets .ev-lv:not([hidden])');
  const r = await p.evaluate(() => {
    const s = document.querySelector('#tickets'), top = document.querySelector('#top');
    const lis = [...s.querySelectorAll('.ev-rl li')].filter(li => !li.hidden);
    const now = s.querySelector('.ev-rl li.now');
    const rl = s.querySelector('.ev-rl').getBoundingClientRect();
    return {
      apres: !!(top.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING),
      avantTexte: !document.querySelector('#about') || !!(s.compareDocumentPosition(document.querySelector('#about')) & Node.DOCUMENT_POSITION_FOLLOWING),
      titre: s.querySelector('h2').textContent,
      visibles: lis.map(li => li.className + ':' + li.textContent.replace(/\s+/g, ' ').trim()),
      now: now.textContent, centre: getComputedStyle(now).textAlign,
      uneLigne: lis.every(li => Math.abs(li.getBoundingClientRect().top - lis[0].getBoundingClientRect().top) < 2),
      dedans: lis.every(li => li.getBoundingClientRect().right <= rl.right + 1 && li.getBoundingClientRect().left >= rl.left - 1),
      nom: s.querySelector('.ev-th h3').getBoundingClientRect().width, prix: s.querySelector('.ev-tp').textContent, vendu: s.querySelector('.ev-lv').textContent,
      texte: s.textContent, mini: Math.min(...[...s.querySelectorAll('*')].filter(x => x.childNodes.length && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(x => parseFloat(getComputedStyle(x).fontSize))),
      ov: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      plus: s.querySelector('.ev-pl').getBoundingClientRect().height, moins: s.querySelector('.ev-mi').getBoundingClientRect().width,
    };
  });
  assert.ok(r.apres && r.avantTexte, 'billets juste après le haut, avant la description');
  assert.match(r.titre, /tickets/i);
  assert.equal(r.visibles.length, 4, `4 releases visibles : ${r.visibles}`);
  assert.match(r.visibles[0], /done/, 'la dernière release épuisée');
  assert.match(r.visibles[0], /Sold out/);
  assert.match(r.now, /First/); assert.match(r.now, /€25/); assert.match(r.now, /On sale/);
  assert.equal(r.centre, 'center');
  assert.ok(r.uneLigne && r.dedans, 'releases sur une seule ligne, dans la carte');
  assert.ok(r.nom > 80, `nom du billet visible (${r.nom}px)`);
  assert.match(r.prix, /€25/);
  assert.match(r.vendu, /85% sold/); assert.match(r.vendu, /Second/);
  assert.doesNotMatch(r.texte, /\b(10|170|200|80) (left|tickets|remaining)\b|remaining/i, 'aucune quantité');
  assert.ok(r.mini >= 12, `texte ≥ 12 px (${r.mini})`);
  assert.ok(r.plus >= 44 && r.moins >= 44, 'boutons + et − de 44 px');
  assert.equal(r.ov, 0);
  await ctx.close();
});

test('% vendu masqué sous 80 %', async () => {
  const d = structuredClone(DISPO); d.events[0].tiers[2].reste = 75; d.events[0].activeTier.reste = 75;
  const { ctx, p } = await page(375, d);
  await p.waitForSelector('#tickets .ev-rl li.now');
  await p.waitForTimeout(300);
  assert.equal(await p.$eval('#tickets .ev-lv', x => x.hidden), true);
  await ctx.close();
});

test('choisir 3 billets : total, puis Checkout ouvre le paiement avec la quantité ; « Add to cart » remplit le panier', async () => {
  const { ctx, p } = await page(375);
  let corps = null;
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { corps = r.request().postDataJSON(); r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"test"}' }); });
  await p.waitForSelector('#tickets .ev-rl li.now');
  assert.equal(await p.$eval('#tickets .ev-co', x => x.disabled), true, 'paiement désactivé sans billet');
  for (let i = 0; i < 3; i++) await p.click('#tickets .ev-pl');
  assert.equal(await p.$eval('#tickets output', x => x.textContent), '3');
  await p.waitForFunction(() => /€75/.test(document.querySelector('#tickets .ev-tot').textContent), null, { timeout: 3000 }); // le total change quand le billet s'y pose
  await p.click('#tickets .ev-ajout');
  await p.waitForFunction(() => (localStorage.getItem('makena_cart') || '[]') !== '[]'); // le panier se charge à la demande
  const panier = await p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]'));
  assert.deepEqual(panier.map(l => [l.ticketId, l.quantity]), [['pt27_all_white_night', 3]]);
  await p.evaluate(() => localStorage.removeItem('makena_cart'));
  assert.equal(await p.$eval('#tickets output', x => x.textContent), '0', 'choix remis à zéro après l’ajout');
  await p.keyboard.press('Escape');
  await p.evaluate(() => { for (let i = 0; i < 3; i++) document.querySelector('#tickets .ev-pl').click(); document.querySelector('#tickets .ev-co').click(); });
  for (let i = 0; i < 40 && !corps; i++) await p.waitForTimeout(100);
  assert.ok(corps, 'session de paiement demandée');
  assert.equal(corps.ticketId, 'pt27_all_white_night'); assert.equal(corps.quantity, 3);
  await ctx.close();
});

test('page soirée : panier chargé seulement au besoin, disponibilité demandée une seule fois', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 900 } }); await horsLigne(ctx);
  let appels = 0;
  await ctx.route('**/.netlify/functions/ticket-availability', r => { appels++; r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DISPO) }); });
  const p = await ctx.newPage(); await p.goto(srv.url + PAGE);
  await p.waitForSelector('#tickets .ev-rl li.now'); await p.waitForTimeout(400);
  assert.equal(await p.locator('script[src*="/assets/site/panier.js"]').count(), 0, 'panier.js absent au chargement');
  assert.equal(await p.locator('link[href*="/assets/site/achat.css"]').count(), 0, 'achat.css absent au chargement');
  assert.equal(appels, 1);
  await ctx.close();
});

test('le haut renvoie vers les billets (plus de « Add to Cart » isolé)', async () => {
  const { ctx, p } = await page(375);
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => ({ cart: !!document.querySelector('#top .btn-cart'), lien: document.querySelector('#top .fs-bt a.mk-btn--org')?.getAttribute('href'), txt: document.querySelector('#top .fs-bt a.mk-btn--org')?.textContent }));
  assert.equal(r.cart, false);
  assert.equal(r.lien, '#tickets');
  assert.match(r.txt, /€15/);
  await ctx.close();
});

test('soirée complète : releases toutes épuisées, achat impossible', async () => {
  const d = structuredClone(DISPO); d.events[0].soldOut = true; d.events[0].activeTier = null; d.events[0].tiers.forEach(t => { t.reste = 5; t.soldOut = true; t.active = false; });
  const { ctx, p } = await page(375, d);
  await p.waitForSelector('#tickets .ev-tt.is-out');
  const r = await p.evaluate(() => ({ plus: document.querySelector('#tickets .ev-pl').disabled, t: document.querySelector('#tickets .ev-tt').textContent }));
  assert.equal(r.plus, true); assert.match(r.t, /Sold out/);
  await ctx.close();
});

for (const schema of ['light', 'dark']) test(`cases de release (${schema}) : ni contour ni halo`, async () => {
  const { ctx, p } = await page(1280, DISPO, schema);
  await p.locator('.ev-rl li.now').waitFor();
  const r = await p.evaluate(() => [...document.querySelectorAll('.ev-rl li')].filter(e => e.offsetParent).map(e => { const s = getComputedStyle(e); return { sh: s.boxShadow, bw: s.borderTopWidth, ol: s.outlineStyle }; }));
  assert.ok(r.length >= 3);
  for (const c of r) { assert.equal(c.sh, 'none'); assert.equal(c.bw, '0px'); assert.equal(c.ol, 'none'); }
  await ctx.close();
});
