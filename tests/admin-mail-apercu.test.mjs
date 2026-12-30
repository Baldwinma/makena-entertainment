// Réglages › E-mails › « Le jour même » : l'aperçu montre la photo, les détails et la petite liste, avec de l'air autour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { baseMemoire, createAdminToken, ouvrirAdmin } from './aide-admin.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';

test('aperçu du jour même : photo, détails et liste ; couper la photo la retire', async () => {
  const srv = await serveur(), b = await chromium.launch(), base = baseMemoire();
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: { '**/.netlify/functions/admin-site**': async r => {
    const q = r.request(), o = await traiter(new Request(q.url(), { method: q.method(), headers: { authorization: 'Bearer ' + createAdminToken('lea'), 'content-type': 'application/json' }, body: q.postData() || undefined }), { base, purger: async () => true });
    return r.fulfill({ status: o.status, contentType: 'application/json', body: await o.text() });
  } } });
  await p.goto(srv.url + '/admin#/reglages/emails'); await p.click('[data-rg-mail="soiree_jour"]'); await p.waitForSelector('.vz-pan [data-ma-details]');
  assert.ok(await p.isVisible('.vz-pan .ma-photo img')); assert.match(await p.textContent('.vz-pan [data-rg-apercu]'), /Today, in short/);
  const marge = await p.$eval('.vz-pan .ma-details', d => d.querySelector('dt').getBoundingClientRect().left - d.getBoundingClientRect().left);
  assert.ok(marge >= 14, `texte collé au bord : ${marge}px`);
  if (process.env.CAPTURES) { await p.waitForTimeout(800); await p.screenshot({ path: process.env.CAPTURES + '/regl-jour.png' }); }
  await p.evaluate(() => { const c = document.querySelector('.vz-pan [name$="photo"], .vz-pan [data-chemin$="photo"], .vz-pan [id$="photo"]'); c.click(); });
  await p.waitForFunction(() => !document.querySelector('.vz-pan .ma-photo'));
  assert.deepEqual(p.errs, []); await b.close(); srv.close();
});
