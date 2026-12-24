// Réservation : « Who's coming » (Just me / Me + 1 / My crew avec nombre de places), forfait ski, « How to pay », récapitulatif.
// Les montants affichés viennent des mêmes sources que le paiement (lib/trips.js, catalogue des billets, frais de carte).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serveur, chromium, horsLigne, rendu } from './aide.mjs';

const require = createRequire(import.meta.url);
const { processingFee } = require('../netlify/functions/lib/currency.js');
const usd = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const SKI = 27500, FRAIS_SKI = processingFee(SKI, 'USD'), FRAIS_ACOMPTE = processingFee(20000, 'USD'), FRAIS_COMPLET = processingFee(85000, 'USD');

let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });

async function ouvrir(chemin, o = {}) {
  const ctx = await nav.newContext({ viewport: { width: o.largeur || 375, height: 860 }, colorScheme: o.sombre ? 'dark' : 'light' }); await horsLigne(ctx);
  if (o.accord) {
    await ctx.route('https://connect.facebook.net/**', r => r.fulfill({ contentType: 'text/javascript', body: 'window.fbq=window.fbq||function(){}' }));
    await ctx.addInitScript(() => localStorage.setItem('mk-cookies', JSON.stringify({ c: 'oui', t: Date.now() })));
    await ctx.addCookies([{ name: '_fbc', value: 'fb.1.123.clic', url: srv.url }]);
  }
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  p.envoi = null;
  await p.route('**/.netlify/functions/trip-booking-checkout', r => { p.envoi = JSON.parse(r.request().postData()); r.fulfill({ contentType: 'application/json', body: '{"error":"Sold out for this room."}' }); });
  await p.goto(srv.url + chemin);
  return p;
}
const texte = (p, s) => p.textContent(s).then(t => t.replace(/\s+/g, ' ').trim());

test('page rendue : trois choix « Who’s coming », forfait ski au prix du catalogue, deux façons de payer', async () => {
  const h = await rendu('/afriskii-snow-escape');
  assert.match(h, /Just me/); assert.match(h, /Me \+ 1/); assert.match(h, /My crew/);
  assert.match(h, /name="sj-nombre" value="crew"/);
  assert.match(h, /\$275/);
  assert.match(h, /"ski":\{[^}]*"prix":27500/);
  assert.match(h, /name="sj-mode" value="deposit" checked/);
  assert.match(h, /name="sj-mode" value="full"/);
});

test('My crew : places de 3 à 4, forfaits ski limités aux voyageurs, total du jour juste, requête complète', async () => {
  const p = await ouvrir('/afriskii-snow-escape?room=shared');
  assert.equal(await p.isVisible('[data-sj-crew]'), false, 'compteur de places caché tant que My crew n’est pas choisi');
  await p.check('input[name="sj-nombre"][value="crew"]');
  assert.equal(await p.isVisible('[data-sj-crew]'), true);
  assert.equal(await texte(p, '[data-sj-places]'), '3');
  assert.equal(await p.isDisabled('[data-sj-crew] [data-sj-moins]'), true, 'pas moins de 3 : sinon Just me ou Me + 1');
  await p.click('[data-sj-crew] [data-sj-plus]');
  assert.equal(await texte(p, '[data-sj-places]'), '4');
  assert.equal(await p.isDisabled('[data-sj-crew] [data-sj-plus]'), true, '4 places au plus');
  for (let i = 0; i < 4; i++) await p.click('[data-sj-ski] [data-sj-plus]');
  assert.equal(await texte(p, '[data-sj-forfaits]'), '4');
  assert.equal(await p.isDisabled('[data-sj-ski] [data-sj-plus]'), true, 'pas plus de forfaits que de voyageurs');
  await p.click('[data-sj-crew] [data-sj-moins]');
  assert.equal(await texte(p, '[data-sj-forfaits]'), '3', 'une place en moins : un forfait en moins');
  await p.click('[data-sj-crew] [data-sj-plus]');
  await p.click('[data-sj-ski] [data-sj-moins]');
  assert.equal(await texte(p, '[data-sj-forfaits]'), '2');
  const acompte = (20000 + FRAIS_ACOMPTE) * 4 + (SKI + FRAIS_SKI) * 2;
  assert.equal(await texte(p, '[data-sj-du]'), usd(acompte));
  assert.match(await texte(p, '[data-sj-total]'), /\$3,400/, 'prix du séjour pour 4');
  assert.match(await texte(p, '[data-sj-total]'), /\$550/, 'deux forfaits');
  assert.match(await texte(p, '[data-sj-total]'), /\$2,600/, 'solde');
  await p.check('input[name="sj-mode"][value="full"]');
  const complet = (85000 + FRAIS_COMPLET) * 4 + (SKI + FRAIS_SKI) * 2;
  assert.equal(await texte(p, '[data-sj-du]'), usd(complet));
  assert.match(await texte(p, '[data-sj-reserver]'), /4 spots/);
  await p.click('[data-sj-reserver]');
  await p.waitForSelector('dialog[data-sj-dialogue][open]');
  await p.click('[data-sj-aller="2"]');
  for (let i = 0; i < 4; i++) { await p.fill(`#sj-${i}-firstName`, 'Ama' + i); await p.fill(`#sj-${i}-email`, `ama${i}@example.com`); }
  await p.fill('#sj-0-phone', '5551234'); await p.selectOption('#sj-0-country', { index: 1 });
  await p.click('[data-sj-aller="3"]');
  assert.equal(await p.isChecked('input[name="sj-paiement"][value="full"]'), true, 'le choix de la page est repris dans la fenêtre');
  assert.equal(await texte(p, '[data-sj-prix-complet]'), usd(complet));
  await p.check('#sj-conditions');
  await p.click('[data-sj-payer]');
  await p.waitForFunction(() => document.querySelector('#sj-err-3').textContent.includes('Sold out'));
  assert.equal(p.envoi.guestCount, 4);
  assert.equal(p.envoi.guests.length, 4);
  assert.equal(p.envoi.skiPasses, 2);
  assert.equal(p.envoi.paymentType, 'full');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

async function reserverSeul(p) {
  await p.check('input[name="sj-nombre"][value="1"]');
  await p.click('[data-sj-reserver]');
  await p.waitForSelector('dialog[data-sj-dialogue][open]');
  await p.click('[data-sj-aller="2"]');
  await p.fill('#sj-0-firstName', 'Ama'); await p.fill('#sj-0-email', 'ama@example.com');
  await p.fill('#sj-0-phone', '5551234'); await p.selectOption('#sj-0-country', { index: 1 });
  await p.click('[data-sj-aller="3"]');
  await p.check('#sj-conditions');
  await p.click('[data-sj-payer]');
  await p.waitForFunction(() => document.querySelector('#sj-err-3').textContent.includes('Sold out'));
}

test('pixel Meta : accord joint à la réservation seulement s’il a été donné', async () => {
  const sans = await ouvrir('/afriskii-snow-escape?room=shared');
  await reserverSeul(sans);
  assert.equal(sans.envoi.meta, undefined, 'sans accord : rien pour Meta');
  await sans.context().close();
  const avec = await ouvrir('/afriskii-snow-escape?room=shared', { accord: true });
  await reserverSeul(avec);
  assert.equal(avec.envoi.meta.accord, true);
  assert.equal(avec.envoi.meta.fbc, 'fb.1.123.clic');
  assert.deepEqual(avec.errs, []);
  await avec.context().close();
});

test('lien avec choix déjà faits (?guests, ?ski, ?pay) ; chambre privée : une personne, un forfait au plus', async () => {
  const p = await ouvrir('/afriskii-snow-escape?room=shared&guests=3&ski=1&pay=full');
  assert.equal(await p.isChecked('input[name="sj-nombre"][value="crew"]'), true);
  assert.equal(await texte(p, '[data-sj-places]'), '3');
  assert.equal(await texte(p, '[data-sj-forfaits]'), '1');
  assert.equal(await p.isChecked('input[name="sj-mode"][value="full"]'), true);
  await p.check('input[name="sj-chambre"][value="private"]');
  await p.locator('[data-sj-nombre]').waitFor({ state: 'hidden' }); /* le choix se replie (animation) puis se cache */
  assert.equal(await texte(p, '[data-sj-forfaits]'), '0', 'changer de chambre remet les forfaits à zéro');
  await p.click('[data-sj-ski] [data-sj-plus]');
  assert.equal(await p.isDisabled('[data-sj-ski] [data-sj-plus]'), true);
  assert.equal(await texte(p, '[data-sj-du]'), usd(120000 + processingFee(120000, 'USD') + SKI + FRAIS_SKI));
  await p.context().close();
});

for (const [largeur, sombre] of [[375, false], [375, true], [1280, false]]) {
  test(`étapes lisibles et touchables à ${largeur}px${sombre ? ' (sombre)' : ''}`, async () => {
    const p = await ouvrir('/afriskii-snow-escape?room=shared&guests=4&ski=2', { largeur, sombre });
    const m = await p.evaluate(() => {
      const r = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).map(e => e.getBoundingClientRect());
      const cibles = r('.sj-res .sj-seg label, .sj-res .sj-st button');
      const tailles = [...document.querySelectorAll('.sj-res .sj-pa *, .sj-res .sj-suite *')].filter(e => e.offsetParent && e.children.length === 0 && e.textContent.trim()).map(e => parseFloat(getComputedStyle(e).fontSize));
      return { petites: cibles.filter(b => b.width < 44 || b.height < 44).length, n: cibles.length, min: Math.min(...tailles), deborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        seg: r('.sj-res [data-sj-nombre] .sj-seg label').map(b => Math.round(b.top)) };
    });
    assert.ok(m.n >= 9, 'cibles trouvées : ' + m.n);
    assert.equal(m.petites, 0, 'cibles de 44 px au moins');
    assert.ok(m.min >= 12, 'texte de 12 px au moins, trouvé ' + m.min);
    assert.ok(m.deborde <= 0, 'pas de débordement horizontal');
    assert.equal(new Set(m.seg).size, 1, 'les trois choix sur une seule ligne');
    await p.context().close();
  });
}

test('réservation : toucher le voile ferme la fenêtre, ce qui était saisi reste', async () => {
  const p = await ouvrir('/afriskii-snow-escape?room=shared', { largeur: 1100 });
  await p.check('input[name="sj-nombre"]:not([value="crew"]) >> nth=0');
  await p.click('[data-sj-reserver]'); await p.waitForSelector('dialog[data-sj-dialogue][open]');
  await p.click('[data-sj-aller="2"]'); await p.fill('#sj-0-firstName', 'Ama');
  await p.mouse.click(30, 400); await p.waitForFunction(() => !document.querySelector('[data-sj-dialogue]').open);
  await p.click('[data-sj-reserver]'); assert.equal(await p.inputValue('#sj-0-firstName'), 'Ama');
  assert.deepEqual(p.errs, []);
});
