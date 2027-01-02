// Panier solide : réseau coupé puis revenu, panier local abîmé, panier changé dans un autre onglet, pass déjà au panier
// jamais écrasé par « Switch to pass », prix remisé partout pareil, releases lues une seule fois ; lien de groupe et partage.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: new Date('2026-12-11T12:00:00Z') }); });
after(async () => { await b.close(); srv.close(); });
const json = (r, x, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });

async function page(chemin = '/portimao', { panier, avant } = {}) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => json(r, OFFRES));
  if (panier !== undefined) await ctx.addInitScript(v => { if (!sessionStorage.getItem('pose')) { sessionStorage.setItem('pose', '1'); localStorage.setItem('makena_cart', v); } }, panier);
  if (avant) await avant(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' });
  return p;
}
const lire = p => p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]').map(i => [i.ticketId, i.quantity, i.events]));

test('script du panier : premier chargement coupé, l’essai suivant marche', async () => {
  let n = 0;
  const p = await page('/portimao', { avant: ctx => ctx.route('**/assets/site/panier.js*', r => (++n === 1 ? r.abort() : r.continue())) });
  assert.equal(await p.evaluate(() => window.MK.chargerPanier().then(() => 'ok', () => 'ko')), 'ko');
  assert.equal(await p.evaluate(() => Promise.race([window.MK.chargerPanier().then(() => 'ok', () => 'ko'), new Promise(r => setTimeout(r, 3000, 'bloqué'))])), 'ok');
  await p.context().close();
});

test('panier local abîmé : la page et le panier marchent, comme un panier vide', async () => {
  for (const v of ['{}', '"x"', '[null]', '[{}]', '7']) {
    const p = await page('/portimao', { panier: v });
    await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
    await p.waitForSelector('#makena-cart-panel.cart-panel--open');
    assert.equal(await p.$$eval('#makena-cart-panel .cart-item', l => l.length), 0, v);
    assert.deepEqual(p.errs, [], v);
    await p.context().close();
  }
});

test('panier vidé dans un autre onglet : pastille, barre et boutons suivent', async () => {
  const p = await page();
  await (await p.$('#programme .fs-dr .fs-add')).click();
  await p.waitForSelector('.fs-cb:not([hidden]) .fs-cb-ls li', { state: 'attached' });
  const autre = await p.context().newPage(); await autre.goto(srv.url + '/cookies'); await autre.evaluate(() => localStorage.setItem('makena_cart', '[]'));
  await p.waitForFunction(() => document.querySelector('.fs-cb').hidden && !document.querySelector('#programme .fs-add.is-in') && document.querySelector('.mk-cart-n').hidden);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('un pass est déjà au panier : la barre ne propose pas d’en changer (ses soirées seraient perdues)', async () => {
  const pass = OFFRES.passes.find(x => x.id === 'pt27_pass_3'), prises = pass.soirees.slice(0, 3);
  const ligne = { ticketId: pass.id, quantity: 1, events: prises, name: pass.nom, price: pass.prix, currency: 'eur' };
  for (const [avec, panier] of [[false, '[]'], [true, JSON.stringify([ligne])]]) {
    const p = await page('/portimao', { panier });
    const ids = await p.$$eval('#programme .fs-dr', l => l.map(x => x.dataset.ticketId));
    const libres = ids.filter(i => pass.soirees.includes(i) && !prises.includes(i)).slice(0, 2);
    for (const i of libres) await p.evaluate(x => document.querySelector(`#programme .fs-dr[data-ticket-id="${x}"] .fs-add`).click(), i);
    await p.waitForFunction(() => document.querySelectorAll('.fs-cb .fs-cb-ls li').length === 2);
    await p.waitForTimeout(3400);
    assert.equal(await p.$eval('.fs-cb-of', x => x.hidden), avec, avec ? 'pas de proposition' : 'sans pass : proposé comme avant');
    if (avec) assert.deepEqual((await lire(p)).find(l => l[0] === pass.id)[2], prises);
    await p.context().close();
  }
});

test('releases en direct : une seule lecture pour toute la page, panier compris', async () => {
  let n = 0;
  const p = await page('/portimao', { avant: ctx => ctx.route('**/.netlify/functions/ticket-availability', r => { n++; return json(r, { events: [] }); }) });
  await p.evaluate(() => window.MK.chargerPanier()); await p.waitForTimeout(300);
  assert.equal(n, 1);
  await p.context().close();
});

test('code promo et plusieurs fois : même total partout ; l’échéancier compte la remise ; le choix fait reste', async () => {
  const demandes = [];
  const p = await page('/portimao', { avant: async ctx => {
    await ctx.route('**/.netlify/functions/paiement-fois-apercu', r => { const d = JSON.parse(r.request().postData()), total = d.total || 9000; demandes.push(d); return json(r, { offert: true, fois: 2, acompte: total / 2, total, devise: 'eur', echeances: [{ date: '2027-02-01', montant: total / 2 }] }); });
    await ctx.route('**/.netlify/functions/verifier-code', r => json(r, { ok: true, code: 'NOEL', remise: 1000, frais: 100, total: 8000, sousTotal: 8900, devise: 'eur' }));
  } });
  await (await p.$('#programme .fs-dr .fs-add')).click();
  await p.waitForSelector('.fs-cb:not([hidden]) .fs-cb-ls li', { state: 'attached' });
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.waitForSelector('#makena-cart-fois:not([hidden])');
  await p.click('#makena-cart-fois label:has(input[value="1"])');
  await p.fill('#makena-referral-code', 'NOEL'); await p.click('#makena-code-appliquer');
  await p.waitForFunction(() => /80\.00/.test(document.querySelector('#makena-cart-total').textContent));
  await p.waitForFunction(() => /80\.00/.test(document.querySelector('#makena-fois-plein').textContent));
  assert.equal(demandes.at(-1).total, 8000);
  assert.match(await p.textContent('#makena-fois-auj'), /40\.00/);
  assert.equal(await p.$eval('#makena-cart-fois input[value="1"]', i => i.checked), true, 'Pay in 2 reste choisi');
  assert.match(await p.textContent('#makena-cart-checkout'), /40\.00/);
  await p.click('#makena-cart-fois label:has(input[value="0"])');
  assert.match(await p.textContent('#makena-cart-checkout'), /80\.00/);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('propositions du panier : une panne puis un essai suivant les ramène', async () => {
  let n = 0;
  const p = await page('/portimao', { avant: ctx => ctx.route('**/.netlify/functions/offres', r => (++n === 1 ? r.fulfill({ status: 500, body: '' }) : json(r, OFFRES))) });
  const ouvrir = () => p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await ouvrir(); await p.waitForSelector('#makena-cart-panel.cart-panel--open'); await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById('makena-cart-close').click()); await p.waitForTimeout(500);
  await ouvrir(); await p.waitForTimeout(300);
  assert.equal(n, 2);
  await p.context().close();
});

test('lien de groupe : panne du réseau ou du serveur dite comme telle, jamais « lien mort » ; un vrai mauvais lien, si', async () => {
  const lien = '/groupe?g=aaaaaaaaaaaa&t=' + 'j'.repeat(24);
  for (const [faire, attendu] of [[r => r.abort(), /Check your connection/], [r => r.fulfill({ status: 500, body: '' }), /try again/i], [r => json(r, { error: 'x' }, 404), /doesn’t work/]]) {
    const p = await page(lien, { avant: ctx => ctx.route('**/.netlify/functions/groupe-etat*', faire) });
    await p.waitForFunction(() => /connection|again|work/.test(document.querySelector('main').textContent));
    await p.waitForTimeout(200);
    const t = await p.textContent('main');
    assert.match(t, attendu); if (!/work/.test(attendu.source)) assert.ok(!/link doesn’t work/.test(t));
    await p.context().close();
  }
});
