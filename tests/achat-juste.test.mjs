// Achat : le panier montre le prix d'aujourd'hui (pas celui du jour de l'ajout), retire ce qui ne se vend plus, n'est vidé
// que par son propre paiement ; deux paiements lancés vite de suite : seul le dernier s'affiche ; noms des voyageurs gardés.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';

const BRUT = JSON.parse(readFileSync(new URL('../donnees/pages/portimao-2027-welcome-party.json', import.meta.url), 'utf8'));
const lecteur = async k => (k === 'site:page:en:portimao-2027-welcome-party' ? JSON.stringify({ ...BRUT, statut: 'en_vente', ouverture: '', landing: true }) : enVente(k));
let srv, b, OFFRES;
before(async () => { srv = await serveur(lecteur); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: new Date('2026-12-11T12:00:00Z') }); });
after(async () => { await b.close(); srv.close(); });
const json = (r, v, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(v) });
const ligne = (id, x = {}) => { const s = OFFRES.soirees.find(o => o.id === id); return { ticketId: id, quantity: 1, name: s.nom, price: s.prix, currency: s.devise, ...x }; };
const dispo = (id, amount, x = {}) => { const a = { id: 'tier_2', name: 'Early Bird', amount, currency: 'eur', active: true, soldOut: false }; return { ticketId: id, soldOut: false, tiers: [a], activeTier: a, ...x }; };

async function page(chemin, { cart = [], events = [], avant } = {}) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => json(r, OFFRES));
  await ctx.route('**/.netlify/functions/ticket-availability', r => json(r, { events }));
  if (avant) await avant(ctx);
  await ctx.addInitScript(c => { if (!sessionStorage.getItem('pose')) { localStorage.setItem('makena_cart', JSON.stringify(c)); sessionStorage.setItem('pose', '1'); } }, cart);
  const p = await ctx.newPage(); p.ctx = ctx; p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' });
  return p;
}
const ouvrirPanier = async p => { await p.evaluate(() => window.MK.chargerPanier().then(c => c.open())); await p.locator('.cart-panel--open').waitFor(); };
const panier = p => p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]'));

test('release changée depuis l’ajout : le panier prend le prix d’aujourd’hui (ligne et total), pas l’ancien', async () => {
  const p = await page('/portimao', { cart: [ligne('pt27_welcome_party', { price: 1100 })], events: [dispo('pt27_welcome_party', 4700)] });
  await ouvrirPanier(p);
  await p.waitForFunction(() => /€47\.00/.test(document.querySelector('.cart-item__price')?.textContent || ''), null, { timeout: 3000 });
  assert.match(await p.textContent('.cart-item__total'), /€47\.00/);
  assert.equal((await panier(p))[0].price, 4700);
  assert.deepEqual(p.errs, []);
  await p.ctx.close();
});

test('billet qui ne se vend plus (page fermée) : retiré du panier, message qui le nomme, sans dire « sold out »', async () => {
  const p = await page('/portimao', { cart: [ligne('pt27_welcome_party'), ligne('pt27_closing_night')],
    events: [dispo('pt27_welcome_party', 1500), dispo('pt27_closing_night', 1500, { ferme: true })] });
  await ouvrirPanier(p);
  await p.locator('[data-panier-retire]').waitFor({ timeout: 3000 });
  assert.deepEqual((await panier(p)).map(l => l.ticketId), ['pt27_welcome_party']);
  const t = await p.textContent('[data-panier-retire]');
  assert.ok(t.includes(ligne('pt27_closing_night').name)); assert.doesNotMatch(t, /sold out/i); assert.match(t, /no longer on sale/i);
  await p.ctx.close();
});

const commande = (x = {}) => ({ order: { id: 'cs_test_9', customerName: 'Ana B', customerEmail: 'a@x.io', amountTotal: 1500, currency: 'eur', quantity: 1, itemsPurchased: [{ ticketId: 'pt27_welcome_party', name: 'Welcome Party' }], emailDelivery: { sent: true }, ...x },
  tickets: [{ code: 'MK-1', holderName: 'Ana B', eventName: 'Welcome Party', status: 'Valid', qrCode: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', ticketPageUrl: '/ticket?ticket=MK-1' }] });
const merci = (cart, { direct = false, corps = commande() } = {}) => page('/checkout-success?session_id=cs_test_9', { cart, avant: async ctx => {
  await ctx.route('**/.netlify/functions/get-checkout-session*', r => json(r, corps));
  if (direct) await ctx.addInitScript(() => sessionStorage.setItem('mk-paiement-direct', 'cs_test_9'));
} });

test('page de confirmation rouverte plus tard : le nouveau panier n’est pas vidé', async () => {
  const p = await merci([ligne('pt27_welcome_party')]);
  await p.waitForSelector('[data-cmd-ticket]');
  assert.deepEqual(await panier(p), [], 'premier passage : vidé');
  await p.evaluate(c => localStorage.setItem('makena_cart', JSON.stringify(c)), [ligne('pt27_closing_night')]);
  await p.reload(); await p.waitForSelector('[data-cmd-ticket]');
  assert.equal((await panier(p)).length, 1);
  await p.ctx.close();
});

test('billet acheté directement sur sa page : les autres lignes du panier restent', async () => {
  const p = await merci([ligne('pt27_welcome_party'), ligne('pt27_closing_night')], { direct: true });
  await p.waitForSelector('[data-cmd-ticket]');
  assert.deepEqual((await panier(p)).map(l => l.ticketId), ['pt27_closing_night']);
  await p.ctx.close();
});

test('commande remboursée rouverte : dit « refunded », aucun QR', async () => {
  const p = await merci([], { corps: { order: { ...commande().order, rembourse: true, quantity: 0 }, tickets: [] } });
  await p.waitForFunction(() => /refunded/i.test(document.querySelector('h1').textContent), null, { timeout: 3000 });
  assert.equal(await p.locator('.cmd-qr').count(), 0);
  assert.doesNotMatch(await p.textContent('main, #mk-page'), /0 tickets are ready/);
  await p.ctx.close();
});

test('paiement fermé puis relancé pendant le chargement : seul le dernier s’affiche', async () => {
  let n = 0;
  const p = await page('/portimao', { avant: async ctx => {
    await ctx.addInitScript(() => { window.montes = []; window.Stripe = () => ({ initEmbeddedCheckout: async ({ clientSecret }) => ({ mount() { window.montes.push(clientSecret); }, destroy() {} }) }); });
    await ctx.route('**/.netlify/functions/create-checkout-session', async r => { const k = ++n; await new Promise(f => setTimeout(f, k === 1 ? 900 : 300)); await json(r, { clientSecret: `cs_${k}_secret_x`, publishableKey: 'pk' }); });
  } });
  await p.evaluate(async () => { const c = await window.MK.chargerPanier(); const l = q => [{ ticketId: 'pt27_welcome_party', name: 'W', price: 1500, currency: 'eur', quantity: q }];
    c.payer(l(1)); await new Promise(f => setTimeout(f, 100)); document.querySelector('#makena-checkout-modal .checkout-modal__close').click(); c.payer(l(3)); });
  await p.waitForTimeout(1500);
  assert.deepEqual(await p.evaluate(() => window.montes), ['cs_2_secret_x']);
  assert.equal(await p.evaluate(() => sessionStorage.getItem('mk-paiement-direct')), 'cs_2');
  await p.ctx.close();
});

test('landing, « Make it a week » : prix de la release en cours, pas celui de départ', async () => {
  const p = await page('/events/portimao-2027-welcome-party');
  const k = await p.getAttribute('#semaine li[data-ticket-id]', 'data-ticket-id');
  await p.ctx.close();
  const p2 = await page('/events/portimao-2027-welcome-party', { events: [dispo('pt27_welcome_party', 1500), dispo(k, 4700)] });
  const btn = p2.locator(`#semaine li[data-ticket-id="${k}"] .ld-add`);
  await p2.waitForFunction(id => /47/.test(document.querySelector(`#semaine li[data-ticket-id="${id}"] .ld-add`).textContent), k, { timeout: 3000 });
  await btn.click();
  assert.match(await p2.textContent('#tickets .ev-co'), /€47/);
  await btn.click(); assert.match(await btn.textContent(), /47/);
  await p2.ctx.close();
});

test('séjour : une personne de plus garde les noms déjà saisis', async () => {
  const p = await page('/afriskii-snow-escape?room=shared&guests=1&go=1');
  await p.click('[data-sj-aller="2"]'); await p.fill('#sj-0-firstName', 'Ana');
  await p.evaluate(() => document.querySelector('[data-sj-fermer]').click());
  await p.waitForFunction(() => !document.querySelector('[data-sj-dialogue]').open);
  await p.check('input[name="sj-nombre"][value="2"]'); await p.click('[data-sj-reserver]');
  assert.equal(await p.inputValue('#sj-0-firstName'), 'Ana');
  assert.equal(await p.locator('#sj-1-firstName').count(), 1);
  await p.ctx.close();
});
