// Cadrer une photo d'e-mail : glisser, agrandir, garder ; l'original ne change pas. Aperçu clair ou noir. 375 et 1280.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const CAP = process.env.CAPTURES;

test('cadrer : le doigt et les flèches déplacent, le zoom agrandit, garder envoie une copie aux bonnes mesures', async () => {
  for (const largeur of [375, 1280]) {
    let envoi = null;
    const p = await ouvrirAdmin(b, srv, { largeur, routes: {
      '**/.netlify/images?**': r => r.fulfill({ contentType: 'image/webp', body: readFileSync('images/accueil/paris-seine.webp') }),
      '**/.netlify/functions/admin-images': r => { envoi = r.request(); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ url: 'https://a.supabase.co/storage/v1/object/public/site/envois/c.webp' }) }); },
    } });
    await p.goto(srv.url + '/admin#/ventes');
    await p.addStyleTag({ url: '/assets/admin/ecran-listes.css' });
    await p.evaluate(async () => { const m = await import('/assets/admin/cadrer.js'); window.rendu = m.cadrerPhoto('images/accueil/paris-seine.webp'); });
    await p.waitForSelector('[data-cd-garder]:not(:disabled)');
    const ou = () => p.$eval('.cd-cadre img', i => [i.style.left, i.style.top, i.style.width]), debut = await ou();
    const c = await p.locator('[data-cd-cadre]').boundingBox();
    await p.mouse.move(c.x + 60, c.y + 60); await p.mouse.down(); await p.mouse.move(c.x + 60, c.y + 100, { steps: 4 }); await p.mouse.up();
    if (CAP) await p.screenshot({ path: `${CAP}/cadrer-${largeur}.png` });
    const glisse = await ou(); assert.notEqual(glisse[1], debut[1], 'glissé vers le bas');
    await p.focus('[data-cd-cadre]'); await p.keyboard.press('ArrowUp'); assert.notEqual((await ou())[1], glisse[1], 'flèche');
    await p.$eval('#cd-zoom', i => { i.value = '2'; i.dispatchEvent(new Event('input', { bubbles: true })); }); assert.equal((await ou())[2], '200%');
    /* la photo couvre toujours tout le cadre */
    await p.mouse.move(c.x + 60, c.y + 60); await p.mouse.down(); await p.mouse.move(c.x + 1500, c.y + 1500); await p.mouse.up();
    assert.ok(await p.evaluate(() => { const i = document.querySelector('.cd-cadre img').getBoundingClientRect(), k = document.querySelector('.cd-cadre').getBoundingClientRect(); return i.left <= k.left + 1 && i.top <= k.top + 1 && i.right >= k.right - 1 && i.bottom >= k.bottom - 1; }), 'jamais de vide');
    assert.deepEqual(await p.$$eval('.cd :is(button,input)', l => l.filter(e => e.getBoundingClientRect().height < 43.5).length), 0);
    assert.ok(await p.$eval('.cd', d => d.scrollWidth <= d.clientWidth));
    await p.click('[data-cd-forme="large"]'); await p.click('[data-cd-garder]');
    assert.match(await p.evaluate(() => window.rendu), /envois\/c\.webp$/); assert.equal(await p.$('.cd'), null);
    const taille = await p.evaluate(async o => { const i = await createImageBitmap(new Blob([new Uint8Array(o)])); return [i.width, i.height]; }, [...envoi.postDataBuffer()]);
    assert.deepEqual(taille, [1200, 600]); assert.deepEqual(p.errs, []);
    await p.context().close();
  }
});
test('fermer sans garder : rien n’est envoyé', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 375, routes: { '**/.netlify/images?**': r => r.fulfill({ contentType: 'image/webp', body: readFileSync('images/accueil/paris-seine.webp') }) } });
  await p.goto(srv.url + '/admin#/ventes');
  await p.evaluate(async () => { window.rendu = (await import('/assets/admin/cadrer.js')).cadrerPhoto('images/accueil/paris-seine.webp'); });
  await p.waitForSelector('[data-cd-garder]:not(:disabled)'); await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => window.rendu), null); await p.context().close();
});
