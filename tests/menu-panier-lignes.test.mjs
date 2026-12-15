// Panier du menu : chaque commande tient sur 2 lignes (3 au plus), bouton Checkout qui se remplit ; nouvelle icône panier.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const PANIER = [{ ticketId: 'pt27_welcome_party', quantity: 2, name: 'Welcome Party', price: 1500, currency: 'eur' }, { ticketId: 'pt27_soca_dancehall_kompa_reggaeton', quantity: 1, name: 'Soca × Dancehall × Kompa × Reggaeton · Portimão 2027', price: 1500, currency: 'eur' }, { ticketId: 'pt27_all_white_night', quantity: 1, name: 'All White Night', price: 1500, currency: 'eur' }];
const ouvrir = async (w, o = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 }, ...o }); await horsLigne(ctx);
  await ctx.addInitScript(v => localStorage.setItem('makena_cart', v), JSON.stringify(PANIER));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/sign-up', { waitUntil: 'load' });
  await p.click('#mk-mb'); await p.waitForTimeout(900);
  return p;
};

for (const w of [320, 375, 1280]) test(`à ${w} px : chaque commande tient sur 2 lignes, 3 au plus`, async () => {
  const p = await ouvrir(w);
  const l = await p.$$eval('#mk-mcart li', li => li.map(x => {
    const n = x.querySelector('.mk-mcart-nm'), m = x.querySelector('.mk-mcart-mt');
    const lh = parseFloat(getComputedStyle(n).lineHeight);
    return { nom: n.textContent, lignesNom: Math.round(n.getBoundingClientRect().height / lh), meta: m && m.textContent, metaH: m && m.getBoundingClientRect().height, lh, prix: x.querySelector('.mk-mcart-mt b')?.textContent };
  }));
  assert.equal(l.length, PANIER.length);
  for (const x of l) {
    assert.ok(x.lignesNom >= 1 && x.lignesNom <= 2, `${x.nom} : ${x.lignesNom} lignes de nom`);
    assert.ok(x.metaH <= x.lh * 1.6, `${x.nom} : quantité et prix sur une ligne (${x.metaH})`);
    assert.match(x.meta, /\d\s*×\s*€/); assert.match(x.prix || '', /\d/);
  }
  assert.equal(l[0].lignesNom, 1, 'un nom court tient sur une ligne : 2 lignes en tout');
  assert.deepEqual(p.errs, []);
});

test('bouton Checkout : remplissage animé qui pousse à l’action, coupé en mouvement réduit', async () => {
  let p = await ouvrir(375);
  const a = await p.$eval('#mk-mcart .mk-mcart-go', bt => bt.getAnimations({ subtree: true }).filter(x => x.playState === 'running').length);
  assert.ok(a >= 1, 'animation de remplissage en cours');
  p = await ouvrir(375, { reducedMotion: 'reduce' });
  const r = await p.$eval('#mk-mcart .mk-mcart-go', bt => bt.getAnimations({ subtree: true }).filter(x => x.playState === 'running').length);
  assert.equal(r, 0);
});

test('icône panier redessinée : chariot avec roues, lisible', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/');
  const r = await p.$eval('#mk-cart svg', s => ({ roues: s.querySelectorAll('circle').length, w: s.getBoundingClientRect().width }));
  assert.equal(r.roues, 2); assert.ok(r.w >= 20);
});

test('un billet ajouté sur la page d’une soirée reste dans le panier du menu sur les autres pages', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/events/portimao-2027-welcome-party', { waitUntil: 'load' });
  await p.click('#tickets .ev-pl'); await p.click('#tickets .ev-ajout'); await p.waitForTimeout(400);
  await p.goto(srv.url + '/sign-up', { waitUntil: 'load' });
  await p.click('#mk-mb'); await p.waitForTimeout(900);
  assert.match(await p.textContent('#mk-mcart .mk-mcart-l'), /Welcome Party[\s\S]*1\s*×/);
  assert.equal(await p.$eval('#mk-mcart', s => s.hidden), false);
  assert.deepEqual(p.errs, []);
});
