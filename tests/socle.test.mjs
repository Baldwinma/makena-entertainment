import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, DEMO, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };

test('socle.css applique les tokens, passe en sombre sur demande, sans débordement', async () => {
  const p = await page();
  const rep = await p.goto(srv.url + DEMO);
  assert.equal(rep.status(), 200, 'page de démo présente');
  const r = await p.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, btn: document.querySelector('.mk-btn').getBoundingClientRect().height, ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  assert.equal(r.bg, 'rgb(244, 237, 226)');
  assert.ok(r.btn >= 44, 'bouton ≥ 44 px');
  assert.equal(r.ov, 0);
  await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(0, 0, 0)'); // sombre : fond noir neutre (thème Halo)
  assert.deepEqual(p.errs, []);
});

test('en-tête se cache en descendant et revient en remontant', async () => {
  const p = await page();
  await p.goto(srv.url + DEMO);
  const cls = () => p.evaluate(() => document.getElementById('mk-top').className);
  await p.evaluate(() => scrollTo(0, 60)); await p.waitForTimeout(120);
  assert.match(await cls(), /\bsc\b/);
  await p.evaluate(() => scrollTo(0, 700)); await p.waitForTimeout(120);
  assert.match(await cls(), /\bhid\b/);
  await p.evaluate(() => scrollTo(0, 400)); await p.waitForTimeout(120);
  assert.doesNotMatch(await cls(), /\bhid\b/);
  assert.deepEqual(p.errs, []);
});

test('menu s\'ouvre, se ferme avec Échap, focus rendu au bouton', async () => {
  const p = await page();
  await p.goto(srv.url + DEMO);
  await p.click('#mk-mb');
  assert.equal(await p.getAttribute('#mk-mb', 'aria-expanded'), 'true');
  assert.equal((await p.textContent('#mk-mb')).trim(), 'Close');
  assert.ok(await p.evaluate(() => document.getElementById('mk-menu').classList.contains('on')));
  await p.keyboard.press('Escape');
  assert.equal(await p.getAttribute('#mk-mb', 'aria-expanded'), 'false');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'mk-mb');
  assert.deepEqual(p.errs, []);
});

test('menu accessible sans JavaScript', async () => {
  const p = await page({ javaScriptEnabled: false });
  await p.goto(srv.url + DEMO);
  await p.click('#mk-mb');
  await p.waitForTimeout(800);
  assert.ok(await p.isVisible('#mk-menu nav a[href="/trips"]'));
});

test('boutons lisibles : texte d\'une autre couleur que le fond, rembourrage conservé sur <button>', async () => {
  const p = await page();
  await p.goto(srv.url + DEMO);
  const r = await p.evaluate(() => [...document.querySelectorAll('.mk-btn,.mk-pill')].map(e => { const c = getComputedStyle(e); return { t: e.textContent.trim(), fg: c.color, bg: c.backgroundColor, pad: parseFloat(c.paddingLeft) }; }));
  for (const x of r) { assert.notEqual(x.fg, x.bg, `${x.t} : texte = fond`); assert.ok(x.pad >= 14, `${x.t} : rembourrage ${x.pad}`); }
});

const enBas = async p => { await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(700); };

test('bras du vinyle suit le lien survolé', async () => {
  const p = await page();
  await p.goto(srv.url + DEMO); await enBas(p);
  await p.focus('#vytrk a[href="/trips"]'); await p.waitForTimeout(50);
  assert.equal(await p.evaluate(() => document.getElementById('vyarm').style.transform), 'rotate(11.6deg)');
  assert.equal((await p.textContent('#vynpt')).trim(), 'Trips');
  assert.deepEqual(p.errs, []);
});

test('liste d\'invités : vide, incomplet, puis envoi vers sign-up avec l\'e-mail gardé', async () => {
  const p = await page();
  await p.goto(srv.url + DEMO); await enBas(p);
  await p.click('#vyglform button');
  assert.equal((await p.textContent('#vygle')).trim(), 'Enter your email to get the code.');
  await p.fill('#vyglm', 'a@b'); await p.click('#vyglform button');
  assert.equal((await p.textContent('#vygle')).trim(), 'Check the email: it looks incomplete.');
  await p.fill('#vyglm', 'keisha@mail.com');
  assert.equal((await p.textContent('#vygle')).trim(), '', 'message effacé pendant la saisie');
  await Promise.all([p.waitForURL(/\/sign-up$/), p.click('#vyglform button')]);
  assert.equal(await p.inputValue('#email'), 'keisha@mail.com', 'e-mail repris sur sign-up');
  assert.equal(await p.evaluate(() => sessionStorage.getItem('mk-gl-email')), null, 'e-mail effacé du stockage une fois repris');
});

test('sign-up sans e-mail en mémoire ou stockage interdit : champ vide, aucune erreur', async () => {
  const p = await page();
  await p.goto(srv.url + '/sign-up');
  assert.equal(await p.inputValue('#email'), '');
  await p.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('denied'); } }));
  await p.reload();
  assert.equal(await p.inputValue('#email'), '');
  assert.deepEqual(p.errs.filter(e => !/plausible|fetch|network/i.test(e)), []);
});

test('liste d\'invités : sessionStorage interdit, la navigation a lieu sans erreur', async () => {
  const p = await page();
  await p.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('denied'); } }));
  await p.goto(srv.url + DEMO); await enBas(p);
  await p.fill('#vyglm', 'keisha@mail.com');
  await Promise.all([p.waitForURL(/\/sign-up$/), p.click('#vyglform button')]);
  assert.deepEqual(p.errs, []);
});

test('aucun e-mail envoyé à Plausible', async () => {
  const p = await page(); const appels = [];
  await p.exposeFunction('__pl', a => appels.push(a));
  await p.addInitScript(() => { window.plausible = (...a) => window.__pl(JSON.stringify(a)); });
  await p.goto(srv.url + DEMO); await enBas(p);
  await Promise.all([p.waitForURL(/\/trips$/, { waitUntil: 'commit' }).catch(() => {}), p.click('#vytrk a[href="/trips"]', { noWaitAfter: true }).catch(() => {})]); /* attendre la navigation avant d'en lancer une autre */
  await p.goto(srv.url + DEMO); await enBas(p);
  await p.fill('#vyglm', 'keisha@mail.com');
  await Promise.all([p.waitForURL(/\/sign-up$/), p.click('#vyglform button')]);
  assert.ok(appels.length >= 2, 'des événements sont envoyés');
  for (const a of appels) assert.ok(!a.includes('@'), `e-mail dans ${a}`);
});

test('barre collante : le bas du pied de page reste visible au-dessus', async () => {
  const p = await page();
  await p.goto(srv.url + DEMO);
  /* défilement à la molette, comme un visiteur, jusqu'au vrai bas de page */
  for (let i = 0; i < 40; i++) { await p.mouse.wheel(0, 400); await p.waitForTimeout(40); }
  await p.waitForTimeout(900);
  const r = await p.evaluate(() => ({ sb: document.querySelector('.mk-sb').getBoundingClientRect().top, on: document.querySelector('.mk-sb').classList.contains('on'), lg: document.querySelector('.vy-lg').getBoundingClientRect().bottom }));
  assert.ok(r.on, 'barre visible');
  assert.ok(r.lg <= r.sb, `liens légaux (${r.lg}) sous la barre (${r.sb})`);
});

test('reduced-motion : le disque ne tourne pas', async () => {
  const p = await page({ reducedMotion: 'reduce' });
  await p.goto(srv.url + DEMO); await enBas(p);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.vy-disc svg')).animationName), 'none');
});

test('pied de page : marges latérales comme le reste de la page', async () => {
  const p = await page();
  await p.goto(srv.url + DEMO); await enBas(p);
  const x = await p.evaluate(() => document.querySelector('#vynpt').getBoundingClientRect().left);
  assert.ok(x >= 16, `titre collé au bord (${x}px)`);
});

for (const width of [375, 1280]) test(`lisibilité et zones cliquables à ${width} px`, async () => {
  const p = await page({ viewport: { width, height: 800 }, hasTouch: width < 500 });
  await p.goto(srv.url + DEMO); await enBas(p);
  const r = await p.evaluate(() => ({
    petits: [...document.querySelectorAll('header *,#mk-menu *,footer *,.mk-sb *')].filter(e => !e.closest('[aria-hidden="true"]') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.textContent.trim().slice(0, 20)),
    cibles: [...document.querySelectorAll('header a,footer a,footer button,footer input,.mk-sb a')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.height < 44 || b.width < 44); }).map(e => e.textContent.trim() || e.id),
  }));
  assert.deepEqual(r.petits, [], 'texte sous 12 px');
  assert.deepEqual(r.cibles, [], 'cible sous 44 px');
});

test('liste d\'invités sans JavaScript : mène à sign-up sans e-mail dans l\'adresse', async () => {
  const p = await page({ javaScriptEnabled: false });
  await p.goto(srv.url + DEMO);
  await p.locator('#vyglform').scrollIntoViewIfNeeded();
  await p.waitForTimeout(900);
  await p.fill('#vyglm', 'a@b.co');
  await Promise.all([p.waitForURL(u => !u.pathname.startsWith('/maquettes/'), { waitUntil: 'commit' }), p.click('#vyglform button')]);
  const u = new URL(p.url());
  assert.equal(u.pathname, '/sign-up');
  assert.ok(!decodeURIComponent(u.href).includes('@'));
});

test('en-tête : reste visible quand un de ses liens a le focus clavier', async () => {
  const p = await page();
  await p.goto(srv.url + DEMO);
  const cls = () => p.evaluate(() => document.getElementById('mk-top').className);
  await p.evaluate(() => scrollTo(0, 700)); await p.waitForTimeout(120);
  assert.match(await cls(), /\bhid\b/);
  await p.focus('#mk-top #mk-mb'); /* « Tickets » quitte l'en-tête sur téléphone */ await p.waitForTimeout(50);
  assert.doesNotMatch(await cls(), /\bhid\b/, 'le focus fait revenir l\'en-tête');
  await p.evaluate(() => scrollTo(0, 1400)); await p.waitForTimeout(120);
  assert.doesNotMatch(await cls(), /\bhid\b/, 'pas caché tant que le focus est dedans');
  assert.deepEqual(p.errs, []);
});

test('pied de page sans bras de vinyle : aucune erreur, le titre suit quand même', async () => {
  const p = await page();
  await p.route('**' + DEMO, async r => { const res = await r.fetch(); const html = (await res.text()).replace('id="vyarm"', 'id="vyarm-absent"'); await r.fulfill({ response: res, body: html }); });
  await p.goto(srv.url + DEMO);
  assert.equal(await p.locator('#vyarm').count(), 0, 'bras bien retiré pour le test');
  await enBas(p);
  await p.focus('#vytrk a[href="/trips"]'); await p.waitForTimeout(50);
  assert.equal((await p.textContent('#vynpt')).trim(), 'Trips');
  assert.deepEqual(p.errs, []);
});
