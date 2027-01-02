// Cohérence du site : prix masqués partout, ligne de panier inconnue retirable, panier gardé sans paiement confirmé,
// fenêtre de sortie jamais par-dessus le panier, cache qui suit les dates, comptes à rebours à l'heure du lieu, médiathèque.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne } from './aide.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { etendreGaleries } from '../netlify/functions/lib/site/mediatheque.mjs';
import { instant } from '../netlify/functions/lib/site/format.mjs';
import { cacheCdn } from '../netlify/functions/page.mjs';

const jam = JSON.parse(readFileSync(new URL('../donnees/pages/jamaica.json', import.meta.url)));
const ctxRendu = { url: 'https://x/jamaica', base: 'https://x', marque: { nom_long: 'Makena' } };

test('voyage, prix masqués : aucun prix non plus dans le choix de chambre de la liste d’intérêt', () => {
  const avec = MODELES.voyage.rendre({ galerie: [], instagram: [], masquer: {}, ...jam }, ctxRendu).corps;
  const sans = MODELES.voyage.rendre({ galerie: [], instagram: [], ...jam, masquer: { prix: true } }, ctxRendu).corps;
  const prix = jam.tarifs.liste.map(c => c.prix).filter(Boolean);
  assert.ok(prix.length && prix.every(p => avec.includes(p)), 'cas réel : des prix sont affichés');
  assert.match(sans, /data-lb-choix="Triple share"/, 'le choix de chambre reste (billet)');
  const ancien = MODELES.voyage.rendre({ galerie: [], instagram: [], ...jam, masquer: { prix: true }, inscription_formulaire: true }, ctxRendu).corps;
  assert.match(ancien, /name="roomPreference"/, 'le choix de chambre reste (ancien formulaire)');
  for (const p of prix) for (const h of [sans, ancien]) assert.ok(!h.includes(p), `prix ${p} encore visible`);
});

test('médiathèque : même photo avec deux vidéos différentes = deux médias ; un média en double n’entre qu’une fois', () => {
  const med = [
    { photo: 'a.webp', alt: 'Clip 1', video: 'https://sb.test/1.mp4', etiquettes: 'x' },
    { photo: 'a.webp', alt: 'Clip 2', video: 'https://sb.test/2.mp4', etiquettes: 'x' },
    { photo: 'a.webp', alt: 'Clip 2 bis', video: 'https://sb.test/2.mp4', etiquettes: 'x' },
    { photo: 'b.webp', alt: 'Photo', video: '', etiquettes: 'x' },
  ];
  const r = etendreGaleries({ galerie: [{ photo: 'b.webp', alt: 'Déjà là' }], galerie_etiquette: 'x' }, med);
  assert.deepEqual(r.galerie.map(g => g.alt), ['Déjà là', 'Clip 1', 'Clip 2']);
});

test('compte à rebours : visé à l’heure du lieu, le même pour tous les visiteurs', () => {
  assert.equal(instant('2027-06-05', '00:00', 'Portimão', 'Portugal'), '2027-06-05T00:00:00+01:00');
  assert.equal(instant('2027-01-10', '22:00', 'Lisbon'), '2027-01-10T22:00:00+00:00');
  assert.equal(instant('2026-09-03', '22:00', 'Washington D.C.'), '2026-09-03T22:00:00-04:00');
  assert.equal(instant('2027-02-04', '00:00', 'Camelback Resort, Pennsylvania'), '2027-02-04T00:00:00-05:00');
  assert.equal(instant('2026-06-18', '00:00', 'Paris'), '2026-06-18T00:00:00+02:00');
});

test('cache des pages : expire aussi au lendemain d’une date de début ou de fin à venir (page ou menu)', () => {
  const now = Date.parse('2027-06-10T12:00:00Z'), s = c => +/s-maxage=(\d+)/.exec(c)[1];
  assert.equal(s(cacheCdn({ titre: 'x', debut: '2027-06-05', fin: '2027-06-13' }, now)), (Date.parse('2027-06-14T00:00:00Z') - now) / 1000);
  assert.equal(s(cacheCdn({ titre: 'x', evenements: [{ date: '2027-06-10' }, { date: '2027-06-12' }] }, now)), (Date.parse('2027-06-11T00:00:00Z') - now) / 1000);
  assert.equal(s(cacheCdn([{ titre: 'x' }, { menu: [{ sous: [{ debut: '2027-06-18' }] }] }], now)), (Date.parse('2027-06-19T00:00:00Z') - now) / 1000);
  assert.match(cacheCdn({ titre: 'x', debut: '2026-01-01', fin: '2026-01-05' }, now), /s-maxage=31536000/, 'tout est passé : cache durable');
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (chemin, { panier = null, routes = {}, horloge = false, w = 375 } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 } }); await horsLigne(ctx);
  if (panier) await ctx.addInitScript(v => { if (!sessionStorage.getItem('pose')) { localStorage.setItem('makena_cart', v); sessionStorage.setItem('pose', '1'); } }, JSON.stringify(panier));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  for (const [motif, f] of Object.entries(routes)) await p.route(motif, f);
  if (horloge) await p.clock.install();
  await p.goto(srv.url + chemin, { waitUntil: 'load' }); return p;
};
const panierStocke = p => p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart') || '[]'));
const BON = [{ ticketId: 'welcome_party', quantity: 1 }];

test('panier : un billet qui n’existe plus s’affiche, se retire, et ne bloque pas le reste', async () => {
  const p = await page('/sign-up', { panier: [{ ticketId: 'billet_disparu', quantity: 2 }, ...BON] });
  await p.click('#mk-cart'); await p.waitForSelector('#makena-cart-panel.cart-panel--open');
  assert.equal(await p.$$eval('.cart-item', l => l.length), 2, 'les deux lignes sont visibles');
  assert.match(await p.textContent('.cart-item[data-id="billet_disparu"]'), /no longer available/i);
  assert.equal(await p.$$eval('.cart-item[data-id="billet_disparu"] [data-action]', l => l.length), 0, 'pas de quantité à changer');
  await p.click('.cart-item[data-id="billet_disparu"] .cart-item__remove');
  await p.waitForFunction(() => document.querySelectorAll('.cart-item').length === 1);
  assert.deepEqual((await panierStocke(p)).map(i => i.ticketId), ['welcome_party']);
  assert.deepEqual(p.errs, []);
});

test('retour de paiement : le panier n’est vidé que si le paiement est confirmé', async () => {
  const sans = await page('/checkout-success', { panier: BON });
  await sans.waitForFunction(() => /No session/i.test(document.body.textContent));
  assert.equal((await panierStocke(sans)).length, 1, 'page ouverte sans commande : panier gardé');
  const echec = await page('/checkout-success?session_id=cs_x', { panier: BON, routes: { '**/.netlify/functions/get-checkout-session*': r => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"Session not found."}' }) } });
  await echec.waitForFunction(() => /Session not found/i.test(document.body.textContent));
  assert.equal((await panierStocke(echec)).length, 1, 'commande introuvable : panier gardé');
  const ok = await page('/checkout-success?session_id=cs_ok', { panier: BON, routes: { '**/.netlify/functions/get-checkout-session*': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ order: { quantity: 1, itemsPurchased: [{ ticketId: 'welcome_party' }] }, tickets: [] }) }) } });
  await ok.waitForFunction(() => /Thank you/i.test(document.body.textContent));
  assert.equal((await panierStocke(ok)).length, 0, 'paiement confirmé : panier vidé');
});

test('fenêtre de sortie : jamais par-dessus le panier ouvert', async () => {
  const p = await page('/contact', { panier: BON, horloge: true, w: 1280 });
  await p.clock.fastForward(8000);
  await p.click('#mk-cart'); await p.waitForSelector('#makena-cart-panel.cart-panel--open');
  await p.evaluate(() => document.dispatchEvent(new MouseEvent('mouseout', { clientY: -2, clientX: 400, relatedTarget: null, bubbles: true })));
  assert.equal(await p.evaluate(() => document.querySelector('.mk-exit').open), false);
  await p.click('#makena-cart-close'); await p.clock.fastForward(600);
  await p.evaluate(() => document.dispatchEvent(new MouseEvent('mouseout', { clientY: -2, clientX: 400, relatedTarget: null, bubbles: true })));
  assert.equal(await p.evaluate(() => document.querySelector('.mk-exit').open), true, 'panier refermé : la fenêtre peut s’ouvrir');
});

test('pages légales et pages d’événement : chaque lien se touche sur 44 px, sans débordement', async () => {
  for (const chemin of ['/privacy', '/terms', '/refunds', '/dc-welcome-party', '/events/portimao-2027-welcome-party', '/portimao']) {
    const p = await page(chemin);
    const r = await p.evaluate(() => ({
      petits: [...document.querySelectorAll('#mk-page a, #mk-page button, #mk-page summary')].filter(e => e.offsetParent && !e.closest('.mk-skip'))
        .filter(e => { const b = e.getBoundingClientRect(); return b.height < 43.5 || (b.width < 43.5 && b.height < 43.5); }).map(e => e.textContent.trim().slice(0, 30) + ' ' + Math.round(e.getBoundingClientRect().height)),
      deborde: document.documentElement.scrollWidth > innerWidth }));
    assert.deepEqual(r, { petits: [], deborde: false }, chemin);
  }
});
