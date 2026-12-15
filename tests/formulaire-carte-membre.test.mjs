// Sign up : une carte de membre « Guest list » se remplit en direct avec le nom tapé ; chaque champ valide se coche.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (chemin, w = 375) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin); await p.evaluate(() => document.fonts.ready);
  return p;
};
const nom = p => p.$eval('.fo-mc-n', e => ({ t: e.textContent.trim(), vide: e.classList.contains('is-vide') }));

test('/sign-up : la carte de membre affiche le nom tapé, en direct', async () => {
  const p = await page('/sign-up');
  assert.ok(await p.$eval('.fo-carte', c => c.querySelector('.fo-mc').compareDocumentPosition(c.querySelector('form')) & Node.DOCUMENT_POSITION_FOLLOWING), 'la carte est au-dessus des champs');
  assert.deepEqual(await nom(p), { t: 'Your name', vide: true });
  await p.fill('#firstName', 'Ama');
  assert.deepEqual(await nom(p), { t: 'Ama', vide: false });
  await p.fill('#lastName', 'Mensah');
  assert.deepEqual(await nom(p), { t: 'Ama Mensah', vide: false });
  await p.fill('#firstName', ''); await p.fill('#lastName', '');
  assert.deepEqual(await nom(p), { t: 'Your name', vide: true });
  const r = await p.evaluate(() => { const c = document.querySelector('.fo-mc').getBoundingClientRect(); return { l: c.width, h: c.height, ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, maj: getComputedStyle(document.querySelector('.fo-mc-n')).textTransform }; });
  assert.ok(r.l > 220 && r.h > 110, `carte de ${r.l}×${r.h}`);
  assert.equal(r.maj, 'uppercase'); assert.equal(r.ov, 0);
  assert.deepEqual(p.errs, []);
});

test('/sign-up : un champ valide se coche, un champ faux non', async () => {
  const p = await page('/sign-up');
  const coche = id => p.$eval('#' + id, e => e.closest('.vo-ch').classList.contains('is-ok'));
  await p.fill('#email', 'ama@'); await p.locator('#email').blur();
  assert.equal(await coche('email'), false);
  await p.fill('#email', 'ama@mail.com'); await p.locator('#email').blur();
  assert.equal(await coche('email'), true);
  await p.fill('#firstName', 'Ama'); await p.locator('#firstName').blur();
  assert.equal(await coche('firstName'), true);
  await p.fill('#firstName', '');
  assert.equal(await coche('firstName'), false, 'la coche part dès que le champ est vidé');
});

for (const chemin of ['/contact', '/ambassador']) test(`${chemin} : pas de carte de membre`, async () => {
  const p = await page(chemin);
  assert.equal(await p.$('.fo-mc'), null);
});
