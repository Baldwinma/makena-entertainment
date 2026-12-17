// Panier : une ligne de 2 billets ou plus propose « Split with friends » vers /groupe (billet, nombre de personnes, soirées choisies).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';
process.env.MK_SOIREES_OUVERTES = '1';

let srv, b, OFFRES;
before(async () => { srv = await serveur(); b = await chromium.launch(); OFFRES = await chargerOffres(enVente, { maintenant: new Date('2026-12-11T12:00:00Z') }); });
after(async () => { await b.close(); srv.close(); });

const ligne = (id, quantity, events) => { const s = OFFRES.soirees.find(o => o.id === id) || OFFRES.passes.find(o => o.id === id);
  return { ticketId: id, quantity, name: s.nom, price: s.prix, currency: s.devise, ...(events ? { events } : {}) }; };

for (const w of [375, 1280]) {
  test(`panier (${w}px) : lien de partage sur les lignes de 2 billets ou plus seulement, cible de 44 px`, async () => {
    const pass = OFFRES.passes[0];
    const cart = [ligne('pt27_welcome_party', 1), ligne('pt27_closing_night', 3), ligne(pass.id, 2, ['s_a', 's_b'])];
    const ctx = await b.newContext({ viewport: { width: w, height: 812 } }); await horsLigne(ctx);
    await ctx.route('**/.netlify/functions/offres', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(OFFRES) }));
    await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ events: [] }) }));
    await ctx.addInitScript(c => { if (!sessionStorage.getItem('pose')) { localStorage.setItem('makena_cart', JSON.stringify(c)); sessionStorage.setItem('pose', '1'); } }, cart);
    const p = await ctx.newPage();
    await p.goto(srv.url + '/portimao', { waitUntil: 'load' });
    await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
    await p.locator('.cart-panel--open').waitFor();
    assert.equal(await p.locator('.cart-item[data-id="pt27_welcome_party"] .cart-item__split').count(), 0);
    const a = p.locator('.cart-item[data-id="pt27_closing_night"] .cart-item__split');
    assert.equal(await a.textContent(), 'Split it 3 ways →');
    const carte = p.locator('.cart-item[data-id="pt27_closing_night"] .cart-item__groupe');
    assert.equal(await carte.locator('.cart-item__groupe-t').textContent(), 'Coming with friends?');
    assert.match(await carte.locator('.cart-item__groupe-p').textContent(), /^Each pays .+ with their own link\.$/);
    assert.equal(await p.locator(`.cart-item[data-id="${pass.id}"] .cart-item__split`).textContent(), 'Split it 2 ways →');
    const bc = await carte.boundingBox(), bl = await p.locator('.cart-item[data-id="pt27_closing_night"]').boundingBox();
    assert.ok(bc.width >= bl.width * 0.8, 'carte pleine largeur de la ligne');
    for (const sel of ['.cart-item__groupe-h', '.cart-item__groupe-p']) assert.ok((await carte.locator(sel).boundingBox()).height <= 30, sel + ' sur une ligne');
    const t = carte.locator('.cart-item__groupe-t'); assert.ok(await t.evaluate(x => x.scrollWidth <= x.clientWidth), 'titre entier');
    assert.equal(await a.getAttribute('href'), '/groupe?nouveau=pt27_closing_night&n=3');
    assert.equal(await p.locator(`.cart-item[data-id="${pass.id}"] .cart-item__split`).getAttribute('href'), `/groupe?nouveau=${pass.id}&n=2&pe=s_a%2Cs_b`);
    assert.ok((await a.boundingBox()).height >= 36, 'bouton fin (zone de clic agrandie à 44 px par ::after)');
    assert.equal(await a.evaluate(x => getComputedStyle(x, '::after').inset), '-4px 0px');
    assert.ok(parseFloat(await a.evaluate(x => getComputedStyle(x).fontSize)) >= 12);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await ctx.close();
  });
}
