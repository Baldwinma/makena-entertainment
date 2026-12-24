// Admin : « Centrer » une photo — clic sur la photo entière, aperçus ordinateur / mobile / carré, centre gardé dans « <cle>_centre ».
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });

async function editeur(largeur = 1280) {
  const p = await ouvrirAdmin(nav, srv, { largeur });
  await p.goto(srv.url + '/admin#/page/dc-welcome-party');
  await p.waitForSelector('[data-chemin="photo"]');
  return p;
}

test('centrer : clic sur la photo, aperçus mis à jour, centre enregistré avec la page', async () => {
  const p = await editeur();
  await p.click('[data-image-centrer="photo"]');
  await p.waitForSelector('#mka-images:not([hidden]) [data-centre-zone] img');
  await p.waitForFunction(() => document.querySelector('[data-centre-zone] img').complete);
  assert.deepEqual(await p.$$eval('#mka-images [data-apercu]', l => l.map(x => x.dataset.apercu)), ['ordinateur', 'mobile', 'carre']);
  const z = await (await p.$('[data-centre-zone] img')).boundingBox();
  await p.mouse.click(z.x + z.width * 0.2, z.y + z.height * 0.75);
  const pos = await p.$$eval('#mka-images [data-apercu] img', l => l.map(i => i.style.objectPosition));
  assert.deepEqual(pos, ['20% 75%', '20% 75%', '20% 75%']);
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.$eval('#mka-images [data-apercu] img', i => i.style.objectPosition), '21% 75%');
  await p.click('[data-centre-valider]');
  assert.equal(await p.isHidden('#mka-images'), true);
  assert.equal(await p.$eval('.mka-champ:has([data-chemin="photo"]) .mka-vignette', i => i.style.objectPosition), '21% 75%');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.imageCentrer), 'photo');
  await p.click('[data-ad-action="brouillon"]');
  await p.waitForFunction(() => true);
  await p.waitForTimeout(300);
  const envoi = p.requetes.find(r => r.corps?.action === 'brouillon');
  assert.equal(envoi.corps.contenu.photo_centre, '21 75');
  assert.deepEqual(p.errs, []);
});

test('centrer : Échap annule, rien ne change ; « Au milieu » remet 50 50', async () => {
  const p = await editeur();
  await p.click('[data-image-centrer="photo"]');
  await p.waitForSelector('#mka-images:not([hidden]) [data-centre-zone]');
  await p.keyboard.press('Escape');
  assert.equal(await p.isHidden('#mka-images'), true);
  await p.click('[data-image-centrer="photo"]');
  await p.click('[data-centre-milieu]');
  assert.equal(await p.$eval('#mka-images [data-apercu] img', i => i.style.objectPosition), '50% 50%');
  assert.deepEqual(p.errs, []);
});

test('centrer : mobile 375, pas de débordement, boutons 44 px', async () => {
  const p = await editeur(375);
  await p.click('[data-image-centrer="photo"]');
  await p.waitForSelector('#mka-images:not([hidden]) [data-centre-zone]');
  assert.equal(await p.evaluate(() => document.querySelector('#mka-images').scrollWidth <= document.querySelector('#mka-images').clientWidth), true);
  for (const s of ['[data-centre-valider]', '[data-centre-milieu]']) assert.ok((await (await p.$(s)).boundingBox()).height >= 44, s);
});
