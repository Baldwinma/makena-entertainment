// Page trip orientée conversion : prix avec prix par nuit et « Hold this room », semaine en frise compacte,
// inclus regroupés dans une seule carte, liste d'intérêt plus courte avec ses raisons de s'inscrire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu, ancienFormulaire } from './aide.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';

let srv, b;
before(async () => { srv = await serveur(ancienFormulaire('jamaica')); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async w => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/jamaica', { waitUntil: 'load' }); return p;
};

test('admin : prix par nuit (option) et raisons de s’inscrire à la liste', () => {
  const s = MODELES.voyage.schema;
  assert.equal(s.find(c => c.cle === 'tarifs').champs.find(c => c.cle === 'par_nuit')?.type, 'booleen');
  assert.equal(s.find(c => c.cle === 'interet').champs.find(c => c.cle === 'avantages')?.type, 'texte_long');
});

test('prix : prix par nuit à côté du prix, bouton « Hold this room » qui choisit la chambre dans le formulaire', async () => {
  const h = await rendu('/jamaica', ancienFormulaire('jamaica'));
  assert.match(h, /class="vo-pn">~\$142 a night</);
  assert.match(h, /<a class="[^"]*vo-garder[^"]*" href="#interet" data-room="double"/);
  const p = await page(375);
  await p.locator('.vo-garder[data-room="triple"]').evaluate(a => a.click());
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => document.querySelector('[name="roomPreference"]:checked')?.value), 'triple');
  assert.deepEqual(p.errs, []);
});

test('mobile : prix en carrousel horizontal, semaine et inclus compacts, ancien formulaire court', async () => {
  const p = await page(375);
  const r = await p.evaluate(() => {
    const H = id => document.getElementById(id).getBoundingClientRect().height;
    const g = document.querySelector('.vo-pxs');
    const top = n => document.querySelector(`[name="${n}"]`).getBoundingClientRect().top;
    return { carrousel: g.scrollWidth > g.clientWidth + 20, semaine: H('programme'), inclus: H('inclus'), noms: Math.abs(top('firstName') - top('lastName')) < 2,
      pays: Math.abs(top('country') - top('guests')) < 2, av: document.querySelectorAll('#interet .vo-av li').length, ov: document.documentElement.scrollWidth - innerWidth,
      petits: [...document.querySelectorAll('#prix a, #prix button, #interet button, #interet input, #interet select')].filter(e => e.offsetParent && e.type !== 'radio' && e.getBoundingClientRect().height < 44).length };
  });
  assert.ok(r.carrousel, 'carrousel de prix');
  assert.ok(r.semaine < 1000, `semaine ${r.semaine}`);
  assert.ok(r.inclus < 600, `inclus ${r.inclus}`);
  assert.ok(r.noms && r.pays, 'champs côte à côte');
  assert.equal(r.av, 3);
  assert.ok(r.ov <= 0);
  assert.equal(r.petits, 0);
  assert.deepEqual(p.errs, []);
});
