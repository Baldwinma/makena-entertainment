// Intention de sortie : au moment de quitter la page, rappel du panier (s'il n'est pas vide) ou suggestions
// d'events et de voyages en vente. Une fois par session, réglable et désactivable dans l'admin (Commun → Sortie).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne } from './aide.mjs';
import { sortie, schema } from '../netlify/functions/lib/site/modeles/commun.mjs';

const C = JSON.parse(readFileSync(new URL('../donnees/pages/commun.json', import.meta.url)));
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('admin : groupe « Sortie » (activable, textes, suggestions)', () => {
  const g = schema.find(c => c.cle === 'sortie');
  assert.ok(g && g.type === 'groupe');
  assert.deepEqual(g.champs.map(c => c.cle), ['actif', 'destination', 'titre_panier', 'texte_panier', 'bouton_panier', 'titre_vide', 'texte_vide', 'suggestions']);
  assert.equal(g.champs[0].defaut, true);
});

test('rendu : désactivé → rien ; suggestions saisies prioritaires, sinon destinations du menu (3 au plus)', () => {
  assert.equal(sortie({ ...C, sortie: { ...C.sortie, actif: false } }), '');
  const auto = sortie({ ...C, sortie: { ...C.sortie, suggestions: [] }, menu: [{ texte: 'Destinations', href: '/', sous: [1, 2, 3, 4].map(i => ({ texte: 'Ville ' + i, href: '/v' + i, info: 'Jun' })) }] });
  assert.equal((auto.match(/class="mk-exit-s"/g) || []).length, 3);
  assert.match(auto, /href="\/v1"/);
  const main = sortie({ ...C, sortie: { ...C.sortie, suggestions: [{ texte: 'Afriskii', href: '/afriskii', info: 'Feb' }] } });
  assert.match(main, /href="\/afriskii"/);
  assert.doesNotMatch(main, /href="\/v1"/);
});

const ouvrir = async ({ w = 1280, panier = null, chemin = '/contact' } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 } }); await horsLigne(ctx);
  if (panier) await ctx.addInitScript(v => localStorage.setItem('makena_cart', v), JSON.stringify(panier));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.clock.install(); await p.goto(srv.url + chemin, { waitUntil: 'load' }); return p;
};
const quitter = p => p.evaluate(() => document.dispatchEvent(new MouseEvent('mouseout', { clientY: -2, clientX: 400, relatedTarget: null, bubbles: true })));
const ouvert = p => p.evaluate(() => document.querySelector('.mk-exit')?.open || false);

test('PC, panier vide : la souris quitte la page → suggestions ; pas avant quelques secondes ; une seule fois', async () => {
  const p = await ouvrir();
  await quitter(p);
  assert.equal(await ouvert(p), false, 'pas tout de suite après l’arrivée');
  await p.clock.fastForward(8000);
  await quitter(p);
  assert.equal(await ouvert(p), true);
  const r = await p.evaluate(() => { const d = document.querySelector('.mk-exit');
    return { vide: !d.querySelector('.mk-exit-vide').hidden, panier: !d.querySelector('.mk-exit-panier').hidden, liens: d.querySelectorAll('.mk-exit-s').length,
      petits: [...d.querySelectorAll('a,button')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 44).length };
  });
  assert.ok(r.vide && !r.panier, 'variante suggestions');
  assert.ok(r.liens >= 1 && r.liens <= 3);
  assert.equal(r.petits, 0, 'cibles 44 px');
  await p.keyboard.press('Escape');
  await p.clock.fastForward(600); /* la fenêtre redescend avant de se fermer */
  assert.equal(await ouvert(p), false);
  await quitter(p);
  assert.equal(await ouvert(p), false, 'une fois par session');
  assert.deepEqual(p.errs, []);
});

test('PC, panier rempli : rappel du panier avec le nombre de billets et un bouton pour finaliser', async () => {
  const p = await ouvrir({ panier: [{ ticketId: 'pt27_welcome_party', name: 'Welcome Party', quantity: 2, price: 1500, currency: 'eur' }] });
  await p.clock.fastForward(8000);
  await quitter(p);
  assert.equal(await ouvert(p), true);
  const r = await p.evaluate(() => { const d = document.querySelector('.mk-exit');
    return { panier: !d.querySelector('.mk-exit-panier').hidden, vide: !d.querySelector('.mk-exit-vide').hidden, txt: d.querySelector('.mk-exit-panier').textContent, go: !!d.querySelector('.mk-exit-go') }; });
  assert.ok(r.panier && !r.vide);
  assert.match(r.txt, /2/);
  assert.ok(r.go);
  assert.deepEqual(p.errs, []);
});

test('mobile : remontée rapide après lecture → s’ouvre en bas d’écran, sans débordement', async () => {
  const p = await ouvrir({ w: 375, chemin: '/trips' });
  await p.clock.fastForward(8000);
  await p.evaluate(() => { scrollTo(0, document.documentElement.scrollHeight); });
  await p.waitForTimeout(800); /* le site défile en douceur : on attend la fin, en temps réel */
  await p.evaluate(() => { scrollTo(0, 0); });
  await p.waitForTimeout(800);
  assert.equal(await ouvert(p), true);
  const r = await p.evaluate(() => { const d = document.querySelector('.mk-exit').getBoundingClientRect(); return { bas: Math.round(innerHeight - d.bottom), ov: document.documentElement.scrollWidth - innerWidth }; });
  assert.ok(r.bas <= 24, `collé en bas (${r.bas})`);
  assert.ok(r.ov <= 0);
  assert.deepEqual(p.errs, []);
});

test('pas sur les pages après paiement', async () => {
  const h = await (await fetch(srv.url + '/checkout-success')).text();
  assert.doesNotMatch(h, /class="mk-exit"/);
});
