// Barre collante de prix : elle n'apparaît qu'après la zone des prix (trip, destination, événement).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

for (const [chemin, zone] of [['/jamaica', '#prix'], ['/afronation', '#passes'], ['/events/portimao-2027-all-white-night', '#tickets']]) test(`${chemin} : barre de prix seulement après ${zone}`, async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + chemin, { waitUntil: 'load' });
  const etat = async y => { await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(250); return p.evaluate(() => document.querySelector('.mk-sb').classList.contains('on')); };
  const z = await p.$eval(zone, el => { const r = el.getBoundingClientRect(); return { haut: r.top + scrollY, bas: r.bottom + scrollY }; });
  assert.equal(await etat(z.haut - 200), false, 'avant la zone des prix');
  assert.equal(await etat(z.haut + 50), false, 'dans la zone des prix');
  assert.equal(await etat(z.bas + 20), true, 'après la zone des prix');
  assert.equal(await etat(z.haut + 50), false, 'remonte dans la zone : la barre repart');
  await ctx.close();
});
