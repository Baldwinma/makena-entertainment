// Parcours dans un vrai navigateur : code promo gardé d'une page à l'autre, barre juste avec un pass, clavier, réseau coupé, retour arrière, anciens iPhone.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, enVente, voyagesEnVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: new Date('2026-12-11T12:00:00Z') }); });
after(async () => { await b.close(); srv.close(); });
const json = (r, x, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) });
const ligne = (s, quantity = 1, plus = {}) => ({ ticketId: s.id, quantity, name: s.nom, price: s.prix, currency: s.devise, ...plus });

async function page(chemin, panier) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  ctx.payes = []; ctx.codes = []; ctx.refus = false;
  await ctx.route('**/.netlify/functions/offres', r => json(r, OFFRES));
  await ctx.route('**/.netlify/functions/verifier-code', r => { ctx.codes.push(r.request().postDataJSON().code); return ctx.refus ? json(r, { error: 'This code has expired.' }, 400) : json(r, { code: 'SUMMER10', type: 'admin', remise: 300, frais: 120, total: 2820 }); });
  await ctx.route('**/.netlify/functions/create-checkout-session', r => { ctx.payes.push(r.request().postDataJSON()); return json(r, {}, 500); });
  if (panier) await ctx.addInitScript(v => { if (!sessionStorage.getItem('pose')) { sessionStorage.setItem('pose', '1'); localStorage.setItem('makena_cart', v); } }, JSON.stringify(panier));
  const p = await ctx.newPage(); await p.goto(srv.url + chemin, { waitUntil: 'load' });
  return p;
}
const ouvrir = async p => { await p.evaluate(() => window.MK.chargerPanier().then(c => c.open())); await p.waitForSelector('#makena-cart-panel.cart-panel--open'); };

test('code promo accepté : toujours là sur la page suivante, et au paiement depuis la barre ; retiré ou refusé, il ne revient pas', async () => {
  const p = await page('/portimao', [ligne(OFFRES.soirees[0], 2)]), ctx = p.context();
  await ouvrir(p);
  await p.fill('#makena-referral-code', 'summer10'); await p.click('#makena-code-appliquer');
  await p.waitForSelector('#makena-cart-remise:not([hidden])');
  await p.goto(srv.url + '/portimao');
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.checkout()));
  while (!ctx.payes.length) await p.waitForTimeout(50);
  assert.deepEqual([ctx.payes[0].referralCode, ctx.payes[0].codeSaisi], ['SUMMER10', true]);
  await p.goto(srv.url + '/faq'); await ouvrir(p);
  await p.waitForSelector('#makena-cart-remise:not([hidden])');
  assert.equal(await p.inputValue('#makena-referral-code'), 'SUMMER10');
  ctx.refus = true; await p.goto(srv.url + '/faq'); await ouvrir(p);
  await p.waitForFunction(() => /expired/.test(document.getElementById('makena-promo-err').textContent));
  const n = ctx.codes.length; await p.goto(srv.url + '/faq'); await ouvrir(p); await p.waitForTimeout(300);
  assert.equal(ctx.codes.length, n, 'code refusé oublié');
});

test('barre : un pass au panier est compté, le total est celui que « Checkout » paie', async () => {
  const pass = OFFRES.passes.find(x => x.id === 'pt27_pass_3'), s = OFFRES.soirees[0];
  const p = await page('/portimao', [ligne(pass, 1, { events: OFFRES.soirees.slice(1, 4).map(x => x.id) }), ligne(s, 1)]);
  await p.waitForSelector('.fs-cb:not([hidden])');
  const t = await p.textContent('.fs-cb-t');
  assert.match(t, /2 tickets/); assert.match(t, new RegExp('€' + (pass.prix + s.prix) / 100)); assert.doesNotMatch(t, /part(y|ies)/);
});

test('panier au clavier : + garde le focus ; réseau coupé : « Add to cart » le dit', async () => {
  const p = await page('/portimao', [ligne(OFFRES.soirees[0], 2)]); await ouvrir(p);
  await p.focus('.cart-item__qty-btn[data-action=inc]'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.querySelector('.cart-item__qty').textContent === '4');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.action), 'inc');
  const q = await page('/portimao'); await q.context().route('**/assets/site/panier.js*', r => r.abort());
  await q.evaluate(() => document.querySelector('.fs-dr .fs-add').click());
  await q.waitForFunction(() => /Check your connection/.test(document.querySelector('.mk-toast.on')?.textContent || ''));
});

test('séjour : retour arrière, la chambre et le nombre affichés sont bien repris ; la fenêtre garde ses marges', async () => {
  const p = await page('/afriskii-snow-escape');
  const clic = s => p.evaluate(x => document.querySelector(x).click(), s);
  await clic('input[name="sj-chambre"][value="shared"]'); await clic('input[name="sj-nombre"][value="2"]');
  const avant = await p.textContent('[data-sj-reserver]');
  await p.goto(srv.url + '/faq'); await p.goBack();
  await p.waitForFunction(t => { const c = document.querySelector('input[name="sj-chambre"]:checked'), x = document.querySelector('[data-sj-reserver]'); return !c || (x.textContent === t && !x.disabled); }, avant);
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('.sj-dlg .sj-et')].slice(0, 3).every(e => parseFloat(getComputedStyle(e).paddingLeft) >= 16)));
});

test('anciens iPhone (sans color-mix) : en-tête et barre du bas gardent un fond plein', () => {
  const css = readFileSync(new URL('../assets/socle/socle.css', import.meta.url), 'utf8');
  const bloc = css.match(/@supports not \(color:color-mix\(in srgb,red,red\)\)\{(.*)\}/)?.[1] || '';
  assert.match(bloc, /\.mk-top\{background:var\(--sand\)\}/); assert.match(bloc, /\.mk-sb/);
});

test('voyage : date du solde passée → seul « Pay in full » est proposé, et le serveur refuse l’acompte', async () => {
  const trips = (await import('../netlify/functions/lib/trips.js')).default;
  const { cacheCdn } = await import('../netlify/functions/page.mjs');
  const jour = iso => Date.parse(iso);
  assert.equal(trips.soldePasse('Jan 1, 2027', null, jour('2027-01-02T11:00:00Z')), false, 'encore le 1er janvier quelque part');
  assert.equal(trips.soldePasse('Jan 1, 2027', null, jour('2027-01-02T13:00:00Z')), true);
  assert.equal(trips.soldePasse('', { balanceDue: '2027-01-01' }, jour('2027-01-03T00:00:00Z')), true);
  assert.equal(trips.soldePasse('To be announced', {}, jour('2030-01-01T00:00:00Z')), false, 'texte libre : rien ne change');
  assert.match(cacheCdn({ r: { solde_avant: 'Jan 1, 2027' } }, jour('2027-01-02T11:00:00Z')), /s-maxage=3600,/);

  const voyages = voyagesEnVente('afriskii', 'afriskii-snow-escape'), brut = async k => { const x = await voyages(k); return k.startsWith('site:page:en:afriskii') && x ? x.replaceAll('Jan 1, 2099', 'Jan 1, 2020') : x; };
  const s2 = await serveur(brut);
  try {
    for (const [chemin, dialogue] of [['/afriskii-snow-escape', true], ['/afriskii', null]]) {
      const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
      const p = await ctx.newPage(); await p.goto(s2.url + chemin, { waitUntil: 'load' });
            assert.equal(await p.$('input[value="deposit"]'), null, chemin);
      assert.deepEqual(await p.$$eval('.vo-men', l => l.map(x => x.textContent).filter(x => /deposit/i.test(x))), [], chemin);
      await p.evaluate(() => { document.querySelector('input[name="sj-chambre"][value="shared"]').click(); document.querySelector('input[name="sj-nombre"][value="1"]').click(); });
      assert.match(await p.textContent('[data-sj-reserver]'), /\$8\d\d.* today/, chemin);
      assert.doesNotMatch(await p.evaluate(() => document.querySelector('.sj-go').parentElement.innerText), /Jan 1, 2020/, chemin);
      if (!dialogue) continue;
      /* jusqu'au paiement, avec un formulaire Stripe bloqué puis réessayé */
      const envois = []; let bloque = true;
      await ctx.route('**/.netlify/functions/trip-booking-checkout', r => { envois.push(r.request().postDataJSON()); return json(r, { publishableKey: 'pk', clientSecret: 'cs' }); });
      await ctx.route('https://js.stripe.com/**', r => (bloque ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: 'window.Stripe=()=>({initEmbeddedCheckout:async()=>({mount(b){b.textContent="FORMULAIRE"},destroy(){}})})' })));
      await p.click('[data-sj-reserver]'); await p.click('[data-sj-etape="1"] [data-sj-aller="2"]');
      await p.evaluate(() => { for (const c of document.querySelectorAll('[data-sj-invites] select')) c.selectedIndex = 1; for (const i of document.querySelectorAll('[data-sj-invites] input')) { i.value = i.type === 'email' ? 'a@ex.com' : i.type === 'tel' ? '+33612345678' : i.type === 'date' ? '1995-05-05' : 'Ada'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
      await p.click('[data-sj-etape="2"] [data-sj-aller="3"]');
      assert.ok(await p.isVisible('[data-sj-etape="3"]'), 'récapitulatif : ' + await p.textContent('#sj-err-2'));
      await p.check('#sj-conditions'); await p.click('[data-sj-payer]');
      await p.waitForSelector('[data-sj-stripe-encore]'); assert.equal(envois[0].paymentType, 'full');
      bloque = false; await p.click('[data-sj-stripe-encore]');
      await p.waitForFunction(() => document.querySelector('[data-sj-stripe]').textContent === 'FORMULAIRE'); assert.equal(envois.length, 1, 'une seule réservation');
    }
  } finally { s2.close(); }
});

test('séjour : retour arrière avec des choix dans l’adresse, ou un groupe et des forfaits → bouton et prix d’avant', async () => {
  const clic = (p, s) => p.evaluate(x => document.querySelector(x).click(), s);
  for (const [requete, gestes] of [
    ['?room=shared&guests=2&pay=deposit&go=1', ['input[name="sj-nombre"][value="1"]', 'input[name="sj-mode"][value="full"]']],
    ['?room=shared&guests=1&pay=full', ['input[name="sj-mode"][value="deposit"]']],
    ['', ['input[name="sj-chambre"][value="shared"]', 'input[name="sj-nombre"][value="crew"]', '[data-sj-crew] [data-sj-plus]', '[data-sj-ski] [data-sj-plus]']],
  ]) {
    const p = await page('/afriskii-snow-escape' + requete);
    for (const g of gestes) await clic(p, g);
    const lire = () => p.evaluate(() => document.querySelector('[data-sj-reserver]').textContent), avant = await lire();
    await p.goto(srv.url + '/faq'); await p.goBack(); await p.waitForTimeout(400);
    assert.equal(await lire(), avant, requete || 'groupe');
  }
});

test('code promo gardé quand la commande ouverte n’est pas celle du panier ; date de solde sans année ignorée ; focus gardé panier vidé', async () => {
  const trips = (await import('../netlify/functions/lib/trips.js')).default;
  for (const x of ['December 15', 'December 2026', '2027']) assert.equal(trips.finSolde(x), null, x);
  assert.equal(trips.finSolde('January 1st, 2027'), trips.finSolde('2027-01-01'));
  const p = await page('/portimao', [ligne(OFFRES.soirees[0], 1)]); await ouvrir(p);
  await p.focus('.cart-item__remove'); await p.keyboard.press('Enter'); await p.waitForSelector('#makena-cart-panel .cart-panel__voir');
  assert.ok(await p.evaluate(() => document.getElementById('makena-cart-panel').contains(document.activeElement)));
  const q = await page('/portimao', [ligne(OFFRES.soirees[0], 2)]);
  await q.evaluate(() => sessionStorage.setItem('mk-code', 'SUMMER10'));
  const commande = id => ({ id: 'cs_test_a1', payment_status: 'paid', customerName: 'A', quantity: 1, tickets: [], itemsPurchased: [{ ticketId: id, quantity: 1 }], emailDelivery: { sent: true } });
  await q.context().route('**/.netlify/functions/get-checkout-session*', r => json(r, commande('autre_soiree')));
  await q.goto(srv.url + '/checkout-success?session_id=cs_test_a1'); await q.waitForFunction(() => localStorage.getItem('mk_vide_cs_test_a1'));
  assert.equal(await q.evaluate(() => sessionStorage.getItem('mk-code')), 'SUMMER10');
});
