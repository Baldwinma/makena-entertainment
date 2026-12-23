// Éditeur : la vraie page à côté des champs, avec la saisie en cours, sans enregistrer ; agrandie en plein écran ou masquée ;
// la zone qu'on modifie y est encadrée.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

async function preparer(largeur) {
  const p = await ouvrirAdmin(b, srv, { largeur });
  const envois = [];
  await p.route('**/privacy?apercu=1', async r => {
    const corps = r.request().method() === 'POST' ? JSON.parse(r.request().postData()) : null;
    envois.push({ methode: r.request().method(), corps, auth: r.request().headers().authorization });
    r.fulfill({ contentType: 'text/html', body: `<!doctype html><html><body><title>x</title><h1>${corps?.contenu?.titre ?? 'vide'}</h1><div style="height:2000px"></div><p>fin</p></body></html>` });
  });
  await p.goto(srv.url + '/admin#/page/privacy');
  await p.waitForSelector('[data-chemin="titre"]');
  return { p, envois };
}
const etat = p => p.getAttribute('[data-ad-direct]', 'data-ad-direct');

test('En direct : la page se redessine avec la saisie, sans enregistrer de brouillon', async () => {
  const { p, envois } = await preparer(1280);
  assert.equal(await etat(p), 'pose', 'affichée d’office à côté des champs');
  await p.waitForFunction(() => /\S/.test(document.querySelector('[data-ad-direct] iframe')?.srcdoc || ''));
  await p.fill('[data-chemin="titre"]', 'Titre tapé à l’instant');
  await p.waitForFunction(() => (document.querySelector('[data-ad-direct] iframe')?.srcdoc || '').includes('Titre tapé à l’instant'), null, { timeout: 5000 });
  const dernier = envois.at(-1);
  assert.equal(dernier.methode, 'POST');
  assert.match(dernier.auth, /^Bearer /);
  assert.equal(dernier.corps.contenu.titre, 'Titre tapé à l’instant');
  assert.ok(!p.requetes.some(r => r.corps?.action === 'brouillon'), 'aucun brouillon enregistré');
  /* la zone du champ est encadrée dans la page */
  await p.focus('[data-chemin="titre"]');
  const cadre = p.frames().find(f => f !== p.mainFrame());
  await cadre.waitForFunction(() => { const h = document.querySelector('h1'); return h && /224, 51, 122/.test(getComputedStyle(h).outlineColor) && getComputedStyle(h).outlineStyle !== 'none'; }, null, { timeout: 5000 });
  /* l'aperçu ne recouvre pas le formulaire */
  const [form, panneau] = await Promise.all(['[data-pe-champs]', '[data-ad-direct]'].map(s => p.$eval(s, e => e.getBoundingClientRect().toJSON())));
  assert.ok(form.right <= panneau.left + 1, `formulaire ${form.right} / panneau ${panneau.left}`);
  /* agrandir : format au choix, puis réduire */
  await p.click('[data-direct-agrandir]');
  assert.equal(await etat(p), 'grand');
  await p.click('[data-ad-direct] [data-direct-taille="mobile"]');
  assert.equal(await p.getAttribute('[data-ad-direct] [data-direct-taille="mobile"]', 'aria-pressed'), 'true');
  await p.click('[data-direct-fermer]');
  assert.equal(await etat(p), 'pose');
  /* masquer : retenu pour la prochaine page, un bouton la remontre */
  await p.click('[data-direct-masquer]');
  assert.equal(await p.isVisible('[data-ad-direct] iframe'), false);
  p.once('dialog', d => d.accept()); /* saisie abandonnée */
  await p.evaluate(() => { location.hash = '#/page/terms'; });
  await p.waitForFunction(() => /Terms/.test(document.querySelector('[data-pg-changer]')?.textContent || ''));
  assert.equal(await etat(p), 'masque');
  await p.click('[data-ad-action="direct"]');
  assert.equal(await etat(p), 'pose');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('En direct sur mobile : collé en haut au défilement, plein écran fermable, rien ne déborde', async () => {
  const { p } = await preparer(375);
  await p.evaluate(() => scrollTo(0, 900));
  await p.waitForFunction(() => Math.abs(document.querySelector('[data-ad-direct]').getBoundingClientRect().top) < 2);
  assert.ok((await p.$eval('[data-ad-direct]', e => e.getBoundingClientRect().height)) <= 812 * .4, 'laisse la place aux champs');
  await p.click('[data-direct-agrandir]');
  const r = await p.$eval('[data-ad-direct]', e => e.getBoundingClientRect().toJSON());
  assert.ok(r.width >= 370 && r.height >= 600, 'plein écran');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  const h = await p.$eval('[data-ad-direct] [data-direct-fermer]', e => e.getBoundingClientRect().height);
  assert.ok(h >= 44);
  await p.keyboard.press('Escape');
  assert.equal(await etat(p), 'pose');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
