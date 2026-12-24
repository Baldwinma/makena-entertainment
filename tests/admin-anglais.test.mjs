// Admin en anglais : l'écriture est anglaise partout (60%, $650, “mot”, « : » collé), sur les textes, les libellés lus et les écrans avec données.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { ROUTES, baseRemplie } from './donnees-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const json = corps => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(corps) });
const routes = { ...ROUTES,
  '**/.netlify/functions/admin-2fa': json({ actif: false }),
  '**/.netlify/functions/admin-avis': json({ avis: [
    { cle: 'a', billet: 'pt27_closing_night', soiree: 'Closing Night', email: 'eve@x.co', prenom: 'Eve', note: 2, texte: 'Too crowded', statut: 'attente', date: '2027-06-14T10:00:00Z' },
    { cle: 'b', billet: 'pt27_closing_night', soiree: 'Closing Night', email: 'dan@x.co', prenom: 'Dan', note: 5, texte: 'Best night', statut: 'publie', date: '2027-06-14T09:00:00Z' },
  ] }) };
const ECRANS = ['', 'billets', 'ventes', 'scan', 'ambassadeurs', 'codes', 'avis', 'reglages', 'reglages/sejours', 'comptes', 'securite', 'page/portimao', 'page/liens'];

for (const largeur of [390, 1280]) test(`écrans en anglais (${largeur}) : écriture anglaise, sans débordement`, async () => {
  const p = await ouvrirAdmin(b, srv, { largeur, langue: 'en', base: baseRemplie(), routes });
  const fautes = [];
  for (const h of ECRANS) {
    await p.evaluate(x => { location.hash = '#/' + x; }, h);
    await p.waitForFunction(() => !document.querySelector('#mka-main[aria-busy="true"]') && document.querySelector('#mka-main').innerText.trim().length > 20);
    await p.waitForTimeout(250);
    fautes.push(...await p.evaluate(ecran => {
      /* les saisies et l'aperçu du site ne sont pas des textes de l'admin */
      const FR = /\d\s%|«|»|\d\s\$(?!\d)|\S\s[:;!?](\s|$)/, main = document.querySelector('#mka-main');
      const textes = [...main.innerText.split('\n'), ...[...main.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label'))];
      const l = textes.filter(x => FR.test(x)).map(x => `${ecran} : ${x.slice(0, 90)}`);
      if (document.documentElement.scrollWidth > innerWidth) l.push(ecran + ' : déborde');
      return l;
    }, h || 'pages'));
  }
  assert.deepEqual([...new Set(fautes)], []);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('Visiteurs sans visite : « aucune visite » dit une seule fois', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 1280, langue: 'en', base: baseRemplie(), routes });
  await p.evaluate(() => { location.hash = '#/ventes'; });
  await p.waitForSelector('[data-vt-onglet]');
  await p.locator('[data-vt-onglet]').nth(1).click();
  await p.waitForFunction(() => /No visits? /.test(document.querySelector('#mka-main').innerText) && !document.querySelector('#mka-main .mka-squelette'));
  await p.waitForTimeout(300);
  assert.equal((await p.innerText('#mka-main')).match(/No visits? /g).length, 1);
  await p.context().close();
});

test('téléphone : le « % » reste collé à son nombre dans les règles, et Sécurité allume « More »', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 390, langue: 'en', base: baseRemplie(), routes });
  await p.evaluate(() => { location.hash = '#/reglages'; });
  await p.waitForSelector('.ph .ph-colle');
  const seuls = await p.evaluate(() => [...document.querySelectorAll('.ph-colle')].filter(e => e.getClientRects().length !== 1 && e.getBoundingClientRect().height > 60).length);
  assert.equal(seuls, 0);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('.ph .ph-colle')].filter(e => e.textContent.includes('%')).length), 3);
  await p.evaluate(() => { location.hash = '#/securite'; });
  await p.waitForSelector('[data-2fa-activer]');
  assert.equal(await p.locator('.mka-nav a[aria-current="page"]').count(), 0);
  assert.equal(await p.locator('.mka-nav-plus.mka-on').count(), 1);
  await p.context().close();
});

test('mots de l’admin : pourcentage, montant, citation et deux-points selon la langue', async () => {
  const p = await ouvrirAdmin(b, srv, { largeur: 1280, langue: 'en', base: baseRemplie(), routes });
  const lire = () => p.evaluate(async () => {
    const m = await import(document.querySelector('#mka-modules') ? JSON.parse(document.querySelector('#mka-modules').textContent)['i18n.js'] || '/assets/admin/i18n.js' : '/assets/admin/i18n.js');
    return [m.pct(60), m.enDollars(1200), m.cite('Love it'), m.nomme('Open', 'Boat Party')];
  });
  assert.deepEqual(await lire(), ['60%', '$1,200', '“Love it”', 'Open: Boat Party']);
  await p.context().close();
});
