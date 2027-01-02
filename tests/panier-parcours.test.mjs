// Parcours d'achat dans le navigateur : panier partagé entre pages, double clic, réseau lent, confirmation.
import './horloge.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
const OFFRES = await chargerOffres(enVente), S = OFFRES.soirees;
const L = (s, q = 1) => ({ ticketId: s.id, quantity: q, name: s.nom, price: s.prix, currency: s.devise });
const json = (r, x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }), pause = ms => new Promise(r => setTimeout(r, ms));
const STRIPE = "window.Stripe=()=>({initEmbeddedCheckout:async o=>({mount(x){(typeof x==='string'?document.querySelector(x):x).textContent='FORM '+o.clientSecret},destroy(){}})})";
let b, srv, srvL;
before(async () => { const BR = JSON.parse(readFileSync(new URL('../donnees/pages/portimao-2027-welcome-party.json', import.meta.url), 'utf8')); /* landing ouverte, en vente */
  srv = await serveur(); srvL = await serveur(async k => (k === 'site:page:en:portimao-2027-welcome-party' ? JSON.stringify({ ...BR, statut: 'en_vente', ouverture: '', landing: true }) : enVente(k))); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); srvL.close(); });
async function ouvrir(chemin, { panier = [], routes = {}, avant } = {}) {
  const c = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(c);
  await c.route('**/.netlify/functions/offres', r => json(r, OFFRES)); await c.route('**/ticket-availability', r => json(r, { events: [] }));
  await c.route('https://js.stripe.com/**', r => r.fulfill({ contentType: 'text/javascript', body: STRIPE }));
  for (const [u, f] of Object.entries(routes)) await c.route(u, f);
  await c.addInitScript(k => { if (!sessionStorage.getItem('pose')) { sessionStorage.setItem('pose', '1'); localStorage.setItem('makena_cart', JSON.stringify(k)); } }, panier);
  if (avant) await c.addInitScript(avant);
  const p = await c.newPage(); p.dits = []; p.on('dialog', d => { p.dits.push(d.message()); d.accept(); });
  await p.goto(chemin.startsWith('http') ? chemin : srv.url + chemin); p.fermer = () => c.close(); return p;
}
const lignes = p => p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]').map(i => [i.ticketId, i.quantity]));
const deux = (p, sel) => p.evaluate(async s => { const e = document.querySelector(s); e.click(); await new Promise(r => setTimeout(r, 150)); e.click(); }, sel);
const commande = ids => r => json(r, { order: { id: 'cs_9', customerName: 'Ana', amountTotal: 1600, currency: 'eur', quantity: 1, itemsPurchased: ids.map(id => ({ ticketId: id, name: id })), emailDelivery: { sent: true } }, tickets: [{ code: 'MK', holderName: 'Ana', eventName: 'X', status: 'Valid', qrCode: '' }] });

test('billet ajouté dans un autre onglet (ou une page revenue en arrière) : nommé et compté, jamais « no longer available »', async () => {
  const p = await ouvrir('/portimao', { panier: [L(S[0])] }); await p.evaluate(() => MK.chargerPanier().then(c => c.open()));
  const q = await p.context().newPage(); await q.goto(srv.url + '/portimao'); await q.evaluate(l => localStorage.setItem('makena_cart', JSON.stringify(l)), [L(S[0]), { ...L(S[1], 2), ticketId: 'site_ailleurs', name: 'Ailleurs' }]);
  await p.waitForFunction(() => document.querySelectorAll('#makena-cart-items .cart-item').length === 2);
  const t = await p.textContent('#makena-cart-items'); assert.match(t, /Ailleurs/); assert.doesNotMatch(t, /no longer available/i); await p.fermer();
});

test('confirmation : seules les lignes payées quittent le panier ; liste vide : tout, si ce paiement vient d’ici', async () => {
  const aller = async (ids, avant) => { const p = await ouvrir('/checkout-success?session_id=cs_9', { panier: [L(S[0], 2), L(S[3])], avant, routes: { '**/get-checkout-session*': commande(ids) } }); await p.waitForSelector('[data-cmd-ticket]:not([hidden])'); const l = await lignes(p); await p.fermer(); return l; };
  assert.deepEqual(await aller([S[0].id]), [[S[3].id, 1]]);
  assert.equal((await aller([])).length, 2);
  assert.deepEqual(await aller([], () => sessionStorage.setItem('mk-paiement', 'cs_9')), []);
});

test('confirmation : ajout refusé (autre devise), le bouton ne dit pas « Added »', async () => {
  const p = await ouvrir('/checkout-success?session_id=cs_9', { panier: [{ ticketId: 'dc27_x', quantity: 1, name: 'DC', price: 2000, currency: 'usd' }], routes: { '**/get-checkout-session*': commande([S[0].id]) } });
  await p.click('[data-cmd-add]'); await p.waitForFunction(() => !document.querySelector('[data-cmd-add]').disabled, null, { timeout: 5000 });
  assert.equal(p.dits.length, 1); assert.doesNotMatch(await p.textContent('[data-cmd-add]'), /^Added/); await p.fermer();
});

test('double clic : un seul paiement depuis la barre ; un seul ajout quand le script du panier arrive lentement', async () => {
  let n = 0; const routes = { '**/paiement-fois-apercu': async r => { await pause(250); return json(r, { offert: false }); }, '**/create-checkout-session': r => { n++; return json(r, { clientSecret: 'cs_' + n + '_secret', publishableKey: 'pk' }); } };
  const lent = { ...routes, '**/assets/site/panier.js*': async r => { await pause(700); return r.continue(); } };
  let p = await ouvrir('/portimao', { panier: [L(S[0], 2)], routes }); await p.waitForSelector('.fs-cb-go'); await p.evaluate(() => MK.chargerPanier()); await deux(p, '.fs-cb-go'); await pause(900); assert.equal(n, 1); await p.fermer();
  p = await ouvrir('/portimao', { routes: lent }); await deux(p, '#passes .pk-c[data-pass="pt27_pass_all"] .pk-add'); await p.waitForFunction(() => JSON.parse(localStorage.makena_cart).length); await pause(300);
  assert.deepEqual(await lignes(p), [['pt27_pass_all', 1]]); await p.fermer();
  p = await ouvrir(S[0].href, { routes: lent }); await p.evaluate(() => document.querySelector('#tickets .ev-pl').click()); await deux(p, '#tickets .ev-ajout'); await p.waitForFunction(() => JSON.parse(localStorage.makena_cart).length); await pause(300);
  assert.deepEqual(await lignes(p), [[S[0].id, 1]]); await p.fermer();
  n = 0; p = await ouvrir(S[0].href, { routes: lent }); await p.evaluate(() => document.querySelector('#tickets .ev-pl').click()); await deux(p, '#tickets .ev-co'); await pause(1500); assert.equal(n, 1); await p.fermer();
});

test('code promo : le champ ne change pas pendant la vérification', async () => {
  const p = await ouvrir('/portimao', { panier: [L(S[0])], routes: { '**/verifier-code': async r => { await pause(400); return json(r, { ok: true, code: 'AAA', remise: 500, frais: 60, total: 1060 }); } } });
  await p.evaluate(() => MK.chargerPanier().then(c => c.open())); await p.fill('#makena-referral-code', 'AAA'); await p.click('#makena-code-appliquer');
  assert.equal(await p.evaluate(() => document.querySelector('#makena-referral-code').readOnly), true); await p.waitForSelector('#makena-cart-remise:not([hidden])'); await p.fermer();
});

test('séjour : fenêtre fermée pendant l’attente, le paiement de l’ancienne chambre ne s’affiche pas sous la nouvelle', async () => {
  let recu = 0; const p = await ouvrir('/afriskii-snow-escape?room=private&guests=1&go=1', { routes: { '**/trip-booking-checkout': async r => { recu++; await pause(700); return json(r, { clientSecret: 'cs_t', publishableKey: 'pk' }); } } });
  const clic = s => p.evaluate(x => document.querySelector(x).click(), s);
  await p.waitForFunction(() => document.querySelector('[data-sj-dialogue]')?.open); await clic('[data-sj-etape="1"] [data-sj-aller="2"]');
  for (const [k, v] of [['firstName', 'Ana'], ['lastName', 'B'], ['email', 'a@x.io'], ['phone', '612345678']]) await p.fill('#sj-0-' + k, v);
  await p.evaluate(() => { const c = document.querySelector('#sj-0-country'); if (c.tagName === 'SELECT') c.selectedIndex = 1; else c.value = 'France'; });
  await clic('[data-sj-etape="2"] [data-sj-aller="3"]'); await clic('#sj-conditions'); await clic('[data-sj-payer]'); await pause(100); assert.equal(recu, 1);
  await clic('[data-sj-fermer]'); await pause(450); await clic('input[name="sj-chambre"][value="shared"]'); await clic('[data-sj-reserver]'); await pause(900);
  assert.equal(await p.evaluate(() => document.querySelector('[data-sj-etape="4"]').hidden), true);
  assert.equal(await p.evaluate(() => document.querySelector('[data-sj-payer]').disabled), false); await p.fermer();
});

const PASS = OFFRES.passes.find(x => x.id === 'pt27_pass_3'), P3 = { ticketId: PASS.id, quantity: 1, name: PASS.nom, price: PASS.prix, currency: 'eur', events: PASS.soirees.slice(0, 3) };
const noter = k => ({ '**/create-checkout-session': r => { k.push(JSON.parse(r.request().postData())); return json(r, { clientSecret: 'cs_' + k.length + '_secret', publishableKey: 'pk' }); } });
const OFFERT = { offert: true, fois: 3, acompte: 1000, echeances: [{ date: '2027-02-01', montant: 1000 }], total: 3120, devise: 'eur' };

test('achat direct : ni le « Pay in N » ni le code choisis pour le panier ne s’y appliquent', async () => {
  const k = [], routes = { ...noter(k), '**/paiement-fois-apercu': r => json(r, OFFERT) };
  const p = await ouvrir(S[1].href, { panier: [L(S[2], 2)], routes }); await p.evaluate(async () => { const c = await MK.chargerPanier(); c.open(); await new Promise(r => setTimeout(r, 500)); const f = document.querySelector('#makena-cart-fois input[value="1"]'); f.click(); document.getElementById('makena-cart-close').click(); });
  await p.evaluate(() => { document.getElementById('makena-referral-code').value = 'BRUNCH'; });
  await p.evaluate(l => MakenaCart.payer([l]), L(S[1])); await pause(400);
  assert.equal(k.length, 1); assert.equal(k[0].referralCode, 'BRUNCH'); assert.equal(k[0].codeSaisi, undefined); assert.equal(k[0].plusieursFois, undefined); await p.fermer();
});

test('barre : panier changé et payé depuis le tiroir pendant l’aperçu → un seul paiement, le bon', async () => {
  for (const offert of [false, true]) {
    const k = [], p = await ouvrir('/portimao', { panier: [L(S[0], 2)], routes: { ...noter(k), '**/paiement-fois-apercu': async r => { await pause(900); return json(r, offert ? OFFERT : { offert }); } } });
    await p.waitForSelector('.fs-cb-go'); await p.evaluate(async () => { const c = await MK.chargerPanier(); document.querySelector('.fs-cb-go').click(); await new Promise(r => setTimeout(r, 100)); c.open(); });
    await p.evaluate(() => { document.querySelector('#makena-cart-items [data-action="inc"]').click(); document.querySelector('#makena-cart-checkout').click(); });
    await pause(1500); assert.deepEqual(k.map(x => x.items[0].quantity), [3]);
    assert.equal(await p.evaluate(() => document.querySelector('#makena-cart-panel').classList.contains('cart-panel--open') && !!document.querySelector('.checkout-modal--open')), false); await p.fermer();
  }
});

test('prix changé dans un autre onglet : le panier ouvert montre le nouveau total', async () => {
  const p = await ouvrir('/portimao', { panier: [L(S[0], 2)] }); await p.evaluate(() => MK.chargerPanier().then(c => c.open()));
  const q = await p.context().newPage(); await q.goto(srv.url + '/trips'); await q.evaluate(l => localStorage.setItem('makena_cart', JSON.stringify(l)), [{ ...L(S[0], 2), price: 7700 }]);
  await pause(300); assert.match(await p.textContent('#makena-cart-items'), /77/); await p.fermer();
});

test('landing : double clic sur réseau lent → un paiement ; pass ajouté ailleurs → « Switch » ne remplace pas ses soirées', async () => {
  const k = []; let p = await ouvrir(srvL.url + S[0].href, { routes: { ...noter(k), '**/assets/site/panier.js*': async r => { await pause(700); return r.continue(); } } });
  await p.evaluate(() => document.querySelector('.ld-tt .ev-pl').click()); await deux(p, '.ld-go'); await pause(1500); assert.equal(k.length, 1); await p.fermer();
  p = await ouvrir(srvL.url + S[0].href); await p.evaluate(() => { const b = document.querySelector('.ld-tt .ev-pl'); b.click(); b.click(); }); await p.waitForSelector('.ld-of:not([hidden])', { timeout: 8000 });
  const u = p.url(); await p.evaluate(l => { localStorage.setItem('makena_cart', JSON.stringify(l)); document.querySelector('.ld-of button').click(); }, [P3]); await pause(600);
  assert.equal(p.url(), u); assert.equal(await p.evaluate(() => sessionStorage.getItem('mk_switch')), null); await p.fermer();
});
