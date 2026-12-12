// Pass au choix, soirées toutes choisies (maquette 3) : liste numérotée des soirées, « Ready », bouton « Book your spot · prix »
// qui met le pass au panier et l'ouvre, puis « Change my picks » en bouton teinté juste dessous. Avant d'avoir tout choisi : comme avant.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const PANIER = [{ ticketId: 'pt27_pass_3', quantity: 1, name: '3X Access Pass · Portimao 2027', price: 3900, currency: 'eur', events: [] }];
const page = async (events, w = 375) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 503, body: '' }));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  const ids = await p.evaluate(() => document.querySelector('[data-pass="pt27_pass_3"]').dataset.soirees.split(' ').filter(Boolean));
  if (events) {
    await p.evaluate(([l, ev]) => { l[0].events = ev; localStorage.setItem('makena_cart', JSON.stringify(l)); }, [PANIER, events(ids)]);
    await p.reload({ waitUntil: 'load' });
  }
  return p;
};
const carte = p => p.locator('[data-pass="pt27_pass_3"]');

test('aucun choix : un seul bouton « Choose your 3 parties », pas de Book your spot', async () => {
  const p = await page(null); const c = carte(p);
  assert.match(await c.locator('.pk-ch').textContent(), /Choose your 3 parties/);
  assert.equal(await c.locator('.pk-bk').isVisible(), false);
  assert.equal(await c.locator('.pk-pl').isVisible(), false);
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('choix partiel : pas encore de Book your spot', async () => {
  const p = await page(ids => ids.slice(0, 1)); const c = carte(p);
  assert.equal(await c.locator('.pk-bk').isVisible(), false);
  assert.match(await c.locator('.pk-ch').textContent(), /Change my picks/);
  await p.context().close();
});

test('choix complet : liste numérotée, Ready, Book your spot · prix, puis Change my picks dessous', async () => {
  const p = await page(ids => ids.slice(0, 3)); const c = carte(p);
  const noms = await p.evaluate(() => document.querySelector('[data-pass="pt27_pass_3"]').dataset.soirees.split(' ').filter(Boolean).slice(0, 3).map(id => document.querySelector(`#pk-sheet .pk-o[data-e="${id}"]`).dataset.nom));
  assert.deepEqual((await c.locator('.pk-pl li').allTextContents()).map(x => x.trim()), noms);
  assert.equal(await c.locator('.pk-pret').isVisible(), true);
  assert.match(await c.locator('.pk-pret').textContent(), /Ready/);
  assert.equal(await c.locator('.pk-sl').isVisible(), false);
  assert.equal(await c.locator('.pk-sn').isVisible(), false);
  const bk = c.locator('.pk-bk'), ch = c.locator('.pk-ch');
  assert.match(await bk.textContent(), /^Book your spot · €\d+/);
  assert.match(await ch.textContent(), /Change my picks/);
  const [rb, rc] = [await bk.boundingBox(), await ch.boundingBox()];
  assert.ok(rc.y > rb.y + rb.height - 1, 'Change my picks est sous Book your spot');
  assert.ok(rb.height >= 44 && rc.height >= 44, 'cibles 44 px');
  assert.notEqual(await bk.evaluate(e => getComputedStyle(e).backgroundColor), await ch.evaluate(e => getComputedStyle(e).backgroundColor), 'deux styles distincts');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await p.context().close();
});

test('Book your spot : le pass part au panier avec ses soirées et le panier s’ouvre', async () => {
  const p = await page(ids => ids.slice(0, 3));
  await p.evaluate(() => localStorage.removeItem('makena_cart'));
  await carte(p).locator('.pk-bk').click();
  await p.waitForFunction(() => (JSON.parse(localStorage.getItem('makena_cart')) || []).some(l => l.ticketId === 'pt27_pass_3' && l.events.length === 3), null, { timeout: 5000 });
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('Change my picks rouvre la feuille de choix', async () => {
  const p = await page(ids => ids.slice(0, 3));
  await carte(p).locator('.pk-ch').click();
  await p.locator('#pk-sheet').waitFor({ state: 'visible' });
  await p.context().close();
});
