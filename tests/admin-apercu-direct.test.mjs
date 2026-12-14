// Éditeur : panneau « En direct » qui montre la page avec la saisie en cours, sans enregistrer.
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
    r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>x</title><h1>${corps?.contenu?.titre ?? 'vide'}</h1>` });
  });
  await p.goto(srv.url + '/admin#/page/privacy');
  await p.waitForSelector('[data-chemin="titre"]');
  return { p, envois };
}

test('En direct : la page se redessine avec la saisie, sans enregistrer de brouillon', async () => {
  const { p, envois } = await preparer(1280);
  await p.click('[data-ad-action="direct"]');
  await p.waitForSelector('[data-ad-direct]:not([hidden]) iframe');
  assert.equal(await p.getAttribute('[data-ad-action="direct"]', 'aria-pressed'), 'true');
  await p.waitForFunction(() => /\S/.test(document.querySelector('[data-ad-direct] iframe')?.srcdoc || ''));
  await p.fill('[data-chemin="titre"]', 'Titre tapé à l’instant');
  await p.waitForFunction(() => (document.querySelector('[data-ad-direct] iframe')?.srcdoc || '').includes('Titre tapé à l’instant'), null, { timeout: 5000 });
  const dernier = envois.at(-1);
  assert.equal(dernier.methode, 'POST');
  assert.match(dernier.auth, /^Bearer /);
  assert.equal(dernier.corps.contenu.titre, 'Titre tapé à l’instant');
  assert.ok(!p.requetes.some(r => r.corps?.action === 'brouillon'), 'aucun brouillon enregistré');
  /* le panneau ne recouvre pas le formulaire */
  const [form, panneau] = await Promise.all(['.ad-edit-corps', '[data-ad-direct]'].map(s => p.$eval(s, e => e.getBoundingClientRect().toJSON())));
  assert.ok(form.right <= panneau.left + 1, `formulaire ${form.right} / panneau ${panneau.left}`);
  /* format mobile puis fermeture ; la préférence est gardée */
  await p.click('[data-ad-direct] [data-direct-taille="mobile"]');
  assert.equal(await p.getAttribute('[data-ad-direct] [data-direct-taille="mobile"]', 'aria-pressed'), 'true');
  await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/direct-1280.png' });
  await p.click('[data-ad-direct] [data-direct-fermer]');
  assert.equal(await p.isHidden('[data-ad-direct]'), true);
  assert.equal(await p.getAttribute('[data-ad-action="direct"]', 'aria-pressed'), 'false');
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('En direct sur mobile : panneau plein écran fermable, rien ne déborde', async () => {
  const { p } = await preparer(375);
  await p.click('[data-ad-action="direct"]');
  await p.waitForSelector('[data-ad-direct]:not([hidden]) iframe');
  const r = await p.$eval('[data-ad-direct]', e => e.getBoundingClientRect().toJSON());
  assert.ok(r.width >= 370, 'pleine largeur');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  const h = await p.$eval('[data-ad-direct] [data-direct-fermer]', e => e.getBoundingClientRect().height);
  assert.ok(h >= 44);
  await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/direct-375.png' });
  await p.keyboard.press('Escape');
  assert.equal(await p.isHidden('[data-ad-direct]'), true);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
