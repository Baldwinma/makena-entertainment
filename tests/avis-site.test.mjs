// AU6 : avis sur la page destination. Le lien de l'e-mail du lendemain ouvre le formulaire (étoiles pré-cochées) et
// retire le jeton de l'adresse ; sans jeton, les avis publiés s'affichent dès 3, jamais en dessous.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu, enVente } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(enVente); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const AVIS = n => ({ nombre: n, moyenne: 4.7, avis: Array.from({ length: n }, (_, i) => ({ prenom: 'Guest' + i, note: 5 - (i % 2), texte: 'Great night ' + i, date: '2027-06-06' })) });

test('rendu : section #avis masquée avec les billets de la page + script avis.js', async () => {
  const h = await rendu('/afronation', enVente);
  const s = h.match(/<section class="fs-av" id="avis" data-avis="([^"]+)" hidden>/);
  assert.ok(s, 'section avis');
  assert.ok(s[1].split(',').length >= 5, 'billets des soirées');
  assert.match(h, /src="\/assets\/festival\/avis\.js/);
});

for (const [largeur, theme] of [[375, 'light'], [1280, 'dark']]) {
  test(`liste : 3 avis publiés → bloc visible ; 2 → masqué (${largeur}, ${theme})`, async () => {
    const ctx = await b.newContext({ viewport: { width: largeur, height: 900 }, colorScheme: theme }); await horsLigne(ctx);
    let n = 3;
    await ctx.route('**/.netlify/functions/avis?**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(AVIS(n)) }));
    const p = await ctx.newPage();
    await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
    await p.locator('#avis:not([hidden]) .fs-av-l li').first().waitFor();
    assert.equal(await p.locator('#avis .fs-av-l li').count(), 3);
    assert.match(await p.locator('#avis .fs-av-moy').innerText(), /4\.7 out of 5 · 3 reviews/);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
    await p.locator('#avis').scrollIntoViewIfNeeded();
    await p.screenshot({ path: `/tmp/claude-0/s/696797096593/scratchpad/avis-liste-${largeur}.png`, clip: await p.locator('#avis').boundingBox() }).catch(() => {});
    n = 2;
    await p.reload({ waitUntil: 'load' });
    await p.waitForTimeout(300);
    assert.equal(await p.locator('#avis').isHidden(), true);
    await ctx.close();
  });
}

test('formulaire depuis le lien de l’e-mail : 5 étoiles cochées, jeton retiré de l’adresse, envoi, merci', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
  const recus = [];
  await ctx.route('**/.netlify/functions/avis', r => { recus.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"publie":true}' }); });
  const p = await ctx.newPage();
  await p.goto(srv.url + '/afronation?avis=JETON.abc.def&n=5#avis', { waitUntil: 'load' });
  const f = p.locator('#avis form');
  await f.waitFor();
  assert.equal(await p.evaluate(() => location.search), '', 'jeton retiré');
  assert.equal(await f.locator('#av-n5').isChecked(), true);
  const tailles = await f.locator('.fs-av-n label').evaluateAll(ls => ls.map(l => { const r = l.getBoundingClientRect(); return Math.min(r.width, r.height); }));
  assert.ok(tailles.every(t => t >= 44), 'cibles 44px');
  assert.equal(await f.locator('#av-t').evaluate(i => parseFloat(getComputedStyle(i).fontSize)), 16);
  await f.locator('label[for="av-n4"]').click();
  await f.locator('#av-p').fill('Ama');
  await f.locator('#av-t').fill('Loved it');
  await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/avis-form-375.png', clip: await p.locator('#avis').boundingBox() }).catch(() => {});
  await f.locator('button[type=submit]').click();
  await p.locator('#avis .fs-av-ok').waitFor();
  assert.deepEqual(recus, [{ c: 'JETON.abc.def', note: 4, prenom: 'Ama', texte: 'Loved it' }]);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
  await ctx.close();
});
