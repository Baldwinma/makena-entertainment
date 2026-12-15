// Le bloc « Questions » est le même partout (discussion), sauf sur la page FAQ complète ;
// accueil : pas de vide au-dessus de « Get on the list ». (La FAQ et « Get your spot » ont quitté l'accueil.)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (chemin, o = {}) => { const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + chemin, { waitUntil: 'load' }); return p; };
const PAGES = ['/afronation', '/jamaica', '/sign-up', '/pool-parties-portimao'];

for (const chemin of PAGES) {
  test(`${chemin} : les questions sont une discussion, une question touchée affiche sa réponse`, async () => {
    const p = await page(chemin);
    await p.evaluate(() => document.querySelectorAll('.fs-rv,.rv').forEach(e => e.classList.add('in')));
    const c = p.locator('#faq [data-mk-chat]');
    assert.equal(await c.count(), 1);
    const n = await c.locator('.mk-chat-qa details').count();
    assert.ok(n >= 2); assert.equal(await c.locator('.mk-chat-q button').count(), n);
    assert.equal(await c.locator('.mk-chat-qa').isVisible(), false, 'liste sans script cachée');
    assert.ok((await c.locator('.mk-chat-m .mk-bub.b').first().textContent()).length > 5, 'mot d’accueil');
    const q = await c.locator('.mk-chat-q button').first().textContent(), r = await c.locator('.mk-chat-qa details p').first().textContent();
    await c.locator('.mk-chat-q button').first().evaluate(x => x.scrollIntoView({ block: 'center' }));
    await c.locator('.mk-chat-q button').first().click();
    await p.waitForFunction(r => document.querySelector('#faq .mk-chat-m').textContent.includes(r.slice(0, 30)), r, { timeout: 5000 });
    assert.equal(await c.locator('.mk-chat-m .mk-bub.u').textContent(), q);
    assert.equal(await c.locator('.mk-chat-q button').first().isDisabled(), true);
    const t = await c.locator('.mk-chat-q button').evaluateAll(l => l.map(x => x.getBoundingClientRect().height));
    assert.ok(t.every(h => h >= 44), 'cibles de 44 px');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    assert.deepEqual(p.errs, []);
  });
}

test('questions nombreuses : la liste défile et une flèche animée invite à descendre, jusqu’au bout', async () => {
  const p = await page('/pool-parties-portimao'); /* l'accueil n'a plus de questions : une soirée qui en a plus que la hauteur */
  const v = () => p.evaluate(() => { const q = document.querySelector('#faq .mk-chat-q'), f = document.querySelector('#faq .mk-chat-dn'); return { oy: getComputedStyle(q).overflowY, plus: q.scrollHeight > q.clientHeight + 8, fleche: !f.hidden && getComputedStyle(f).display !== 'none', anim: getComputedStyle(f.querySelector('svg')).animationName }; });
  const a = await v();
  assert.equal(a.oy, 'auto'); assert.ok(a.plus, 'plus de questions que la hauteur'); assert.ok(a.fleche); assert.notEqual(a.anim, 'none');
  await p.evaluate(() => { const q = document.querySelector('#faq .mk-chat-q'); q.scrollTop = q.scrollHeight; }); await p.waitForTimeout(200);
  assert.equal((await v()).fleche, false, 'plus de flèche en bas de la liste');
  const p2 = await page('/sign-up');
  assert.equal(await p2.evaluate(() => { const f = document.querySelector('#faq .mk-chat-dn'); return !f.hidden; }), false, 'pas de flèche quand tout tient');
});

test('sans script : questions et réponses restent lisibles ; la page FAQ garde sa liste complète', async () => {
  const p = await page('/afronation', { javaScriptEnabled: false });
  assert.ok(await p.locator('#faq .mk-chat-qa details summary').first().isVisible());
  const h = await rendu('/afronation-portimao-faq');
  assert.ok(!/data-mk-chat/.test(h)); assert.ok((h.match(/<details>/g) || []).length >= 10);
});

test('accueil : pas de vide au-dessus de « Get on the list »', async () => {
  const p = await page('/');
  /* bloc détaché du bandeau (bcf1d3e) : rembourrage de 32 à 48 px, et rien de plus au-dessus du titre */
  const v = await p.evaluate(() => { const j = document.getElementById('join'); return { h: j.querySelector('.mk-tt').getBoundingClientRect().top - j.getBoundingClientRect().top, pad: parseFloat(getComputedStyle(j).paddingTop) }; });
  assert.ok(v.pad <= 48 && v.h <= v.pad + 2, `titre à ${v.h}px du haut du bloc (rembourrage ${v.pad}px)`);
});
