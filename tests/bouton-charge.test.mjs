// Bouton qui charge (maquette « P2 Ressort + billet en bulle ») : rien avant 100 ms, puis le bouton devient un petit billet
// lu par une ligne de scan ; le texte d'attente reste pour le lecteur d'écran ; fini, il reprend sa taille.
// Mouvement réduit : pas de billet, le bouton pâlit seulement. La fenêtre de paiement montre le même billet.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';

let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: new Date('2026-12-11T12:00:00Z') }); });
after(async () => { await b.close(); srv.close(); });

const ligne = id => { const s = OFFRES.soirees.find(o => o.id === id); return { ticketId: id, quantity: 1, name: s.nom, price: s.prix, currency: s.devise }; };
const page = async ({ reduit = false, delai = 700 } = {}) => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: reduit ? 'reduce' : 'no-preference' }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"events":[]}' }));
  await ctx.route('**/.netlify/functions/verifier-code', async r => { await new Promise(f => setTimeout(f, delai));
    r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"This promo code is not valid."}' }); });
  await ctx.route('**/.netlify/functions/create-checkout-session', async r => { await new Promise(f => setTimeout(f, 3000)); r.fulfill({ status: 500, body: '{}' }); });
  await ctx.addInitScript(c => { if (!sessionStorage.getItem('pose')) { localStorage.setItem('makena_cart', JSON.stringify(c)); sessionStorage.setItem('pose', '1'); } }, [ligne('pt27_welcome_party')]);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/portimao', { waitUntil: 'load' });
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.locator('.cart-panel--open').waitFor(); await p.waitForTimeout(400);
  return p;
};
const etat = p => p.evaluate(() => { const x = document.getElementById('makena-code-appliquer');
  return { busy: x.getAttribute('aria-busy'), mkc: x.classList.contains('mkc'), rm: x.classList.contains('mkc-rm'), billet: !!x.querySelector('.mkc-b'), texte: x.textContent.trim(), large: x.getBoundingClientRect().width }; });

test('Apply : billet visible pendant la vérification, puis le bouton revient (texte gardé pour le lecteur d’écran)', async () => {
  const p = await page();
  await p.fill('#makena-referral-code', 'ZZTOP');
  await p.click('#makena-code-appliquer');
  const tout = await etat(p);
  assert.equal(tout.busy, 'true'); assert.equal(tout.mkc, false, 'rien avant 100 ms');
  await p.waitForTimeout(450);
  const pendant = await etat(p);
  assert.ok(pendant.mkc && pendant.billet, 'billet affiché'); assert.match(pendant.texte, /Checking/); assert.ok(pendant.large <= 90, 'resserré en billet');
  await p.waitForTimeout(900);
  const apres = await etat(p);
  assert.equal(apres.busy, null); assert.equal(apres.mkc, false); assert.equal(apres.billet, false);
  assert.deepEqual(p.errs, []);
});

test('mouvement réduit : pas de billet, le bouton pâlit seulement', async () => {
  const p = await page({ reduit: true });
  await p.fill('#makena-referral-code', 'ZZTOP');
  await p.click('#makena-code-appliquer');
  await p.waitForTimeout(400);
  const pendant = await etat(p);
  assert.ok(pendant.rm && !pendant.mkc && !pendant.billet);
  assert.deepEqual(p.errs, []);
});

test('paiement : la fenêtre montre le billet et le texte réglable', async () => {
  const p = await page();
  await p.click('#makena-cart-checkout');
  const ch = p.locator('.checkout-modal__loading');
  await ch.waitFor();
  assert.equal(await ch.locator('.mkc-seul .mkc-b').count(), 1);
  assert.match(await ch.textContent(), /Loading secure checkout/);
  assert.deepEqual(p.errs, []);
});
