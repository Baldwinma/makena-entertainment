// Le bloc « Questions » est le même partout (discussion), sauf sur la page FAQ complète ;
// accueil : bouton « Get your spot » étroit, centré, qui se remplit et se glisse ; pas de vide au-dessus de « Get on the list ».
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (chemin, o = {}) => { const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + chemin, { waitUntil: 'load' }); return p; };
const PAGES = ['/', '/afronation', '/jamaica', '/sign-up', '/pool-parties-portimao'];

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
  const p = await page('/');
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

test('accueil : « Get your spot » est étroit, centré, se remplit de gauche à droite', async () => {
  const p = await page('/');
  const v = await p.evaluate(() => { const k = document.querySelector('.abx .kick'), w = k.closest('.wrap').getBoundingClientRect(), r = k.getBoundingClientRect(), f = k.querySelector('.kf'), cs = getComputedStyle(w ? k.closest('.wrap') : k); const pl = parseFloat(cs.paddingLeft), pr = parseFloat(cs.paddingRight); return { w: r.width, dispo: w.width - pl - pr, g: r.left - w.left - pl, d: w.right - pr - r.right, h: r.height, anim: f ? getComputedStyle(f, '::before').animationName : '' }; });
  assert.ok(v.w < v.dispo - 40, `plus étroit que la colonne (${v.w} / ${v.dispo})`);
  assert.ok(Math.abs(v.g - v.d) < 2, 'centré'); assert.ok(v.h >= 44);
  assert.equal(v.anim, 'mk-remplir');
  const rm = await page('/', { reducedMotion: 'reduce' });
  assert.equal(await rm.$eval('.abx .kick .kf', f => getComputedStyle(f, '::before').animationName), 'none');
});

test('accueil : glisser « Get your spot » ouvre la page, comme un clic', async () => {
  const p = await page('/');
  const k = p.locator('.abx .kick'); for (let i = 0; i < 2; i++) { await k.evaluate(x => x.scrollIntoView({ block: 'center' })); await p.waitForTimeout(600); } /* la page se met encore en place au premier passage */
  const cible = await k.getAttribute('href');
  const r = await k.boundingBox();
  await p.mouse.move(r.x + 30, r.y + r.height / 2); await p.mouse.down(); await p.mouse.move(r.x + 120, r.y + r.height / 2, { steps: 6 }); await p.mouse.move(r.x + 200, r.y + r.height + 60, { steps: 4 }); await p.mouse.up();
  await p.waitForURL(u => u.pathname === cible, { timeout: 5000 });
});

test('accueil : pas de vide au-dessus de « Get on the list »', async () => {
  const p = await page('/');
  const v = await p.evaluate(() => { const j = document.getElementById('join'); return j.querySelector('.mk-tt').getBoundingClientRect().top - j.getBoundingClientRect().top; });
  assert.ok(v <= 14, `titre à ${v}px du haut du bloc`);
});
