import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };
const ouvrir = (p, h = '/') => p.goto(srv.url + h, { waitUntil: 'domcontentloaded' });
const dansVue = (p, s) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }, s);

test('accueil : socle posé, aucune erreur JS', async () => {
  const p = await page();
  await ouvrir(p); await p.waitForTimeout(500);
  assert.equal(await p.locator('#mk-top').count(), 1);
  assert.equal(await p.locator('#mk-menu').count(), 1);
  assert.equal(await p.locator('footer.vy.vy-nogl').count(), 1);
  assert.equal(await p.locator('#vyglform').count(), 0, 'pas de liste dans le pied');
  assert.deepEqual(p.errs, []);
});

test('accueil : /#events et /#faq visibles', async () => {
  const p = await page();
  for (const h of ['events', 'faq']) {
    await ouvrir(p, '/#' + h); await p.waitForTimeout(900);
    assert.ok(await dansVue(p, '#' + h), h + ' dans la vue');
  }
});

test('accueil : liens réels, Reserve vers /afriskii, aucune donnée d\'exemple', async () => {
  const p = await page();
  await ouvrir(p);
  assert.equal(await p.locator('a[href="#"]').count(), 0);
  const res = await p.$$eval('[data-ac-reserve]', l => l.map(a => a.getAttribute('href')));
  assert.ok(res.length >= 1, 'au moins le talon de la carte Afriskii');
  assert.ok(res.every(h => h === '/afriskii'), res.join(','));
  assert.ok(!/SAMPLE/.test(await p.textContent('main')));
});

test('accueil : pas de débordement à 320, 375 et 1280', async () => {
  for (const width of [320, 375, 1280]) {
    const p = await page({ viewport: { width, height: 800 } });
    await ouvrir(p); await p.waitForTimeout(400);
    const [sw, cw] = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    assert.ok(sw <= cw, width + ' px : ' + sw + ' > ' + cw);
  }
});

test('accueil : sans JavaScript, tout le texte est visible', async () => {
  const p = await page({ javaScriptEnabled: false });
  await ouvrir(p);
  const caches = await p.$$eval('main .rv', l => l.filter(e => getComputedStyle(e).opacity !== '1').length);
  assert.equal(caches, 0);
  assert.ok(await p.isVisible('#events h2'));
  assert.ok(await p.isVisible('#ac-board .rowb'));
  assert.ok(await p.isVisible('#faq .mk-chat-qa details summary'));
});

test('accueil : head conservé', async () => {
  const p = await page();
  await ouvrir(p);
  assert.match(await p.title(), /Makena Entertainment/);
  assert.equal(await p.getAttribute('link[rel="canonical"]', 'href'), 'https://makenaevents.com/');
  assert.equal(await p.locator('script[type="application/ld+json"]').count(), 2, 'Organization + événements');
  assert.equal(await p.locator('script[src*="plausible.io"]').count(), 1);
  assert.equal(await p.locator('link[href*="styles.css"]').count(), 0, 'ancien CSS retiré');
});

const fixeNow = (p, iso) => p.addInitScript(t => { window.__acNow = new Date(t).getTime(); }, iso);

test('compte à rebours : jours avant Portimão', async () => {
  const p = await page();
  await fixeNow(p, '2026-12-09T23:00:00Z');
  await ouvrir(p); await p.waitForTimeout(300);
  assert.equal((await p.textContent('#ac-cd [data-u="d"]')).trim(), '177');
  assert.equal((await p.textContent('#ac-cd2 [data-u="d"]')).trim(), '177');
});

test('compte à rebours : date passée → 0, jamais négatif', async () => {
  const p = await page();
  await fixeNow(p, '2027-07-01T00:00:00');
  await ouvrir(p); await p.waitForTimeout(300);
  const v = await p.$$eval('#ac-cd [data-u], #ac-cd2 [data-u]', l => l.map(e => e.textContent.trim()));
  assert.ok(v.every(x => /^0+$/.test(x)), v.join(','));
});

test('Coming up : « On sale » d’abord (choisi au chargement), puis « All » avec les events en vente en tête', async () => {
  const p = await page();
  await ouvrir(p); await p.waitForTimeout(300);
  const ordre = await p.$$eval('#ac-cfl button', l => l.map(b => b.dataset.f));
  assert.deepEqual(ordre, ['vente', 'all']);
  assert.equal(await p.getAttribute('#ac-cfl [data-f="vente"]', 'aria-pressed'), 'true');
  const villes = () => p.$$eval('#ac-board .rowb', l => l.filter(e => e.offsetParent).map(e => e.querySelector('.tiles').getAttribute('aria-label')));
  assert.deepEqual(await villes(), ['Portimão']);
  assert.match(await p.textContent('#ev-portimao .st2'), /On sale/);
  await p.locator('#ac-cfl [data-f="all"]').scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
  await p.$eval('#ac-cfl [data-f="all"]', b => b.click()); /* le filtre, pas le pointeur : l'en-tête fixe qui glisse pourrait capter un clic à la souris */
  await p.waitForSelector('#ac-cfl [data-f="all"][aria-pressed="true"]', { timeout: 5000 }).catch(() => { throw new Error('clic sur All non pris en compte'); });
  await p.waitForFunction(() => [...document.querySelectorAll('#ac-board .rowb')].filter(e => e.offsetParent).length > 1);
  const tous = await villes();
  assert.equal(tous.length, 6);
  assert.equal(tous[0], 'Portimão', 'en vente en tête');
  assert.deepEqual(p.errs, []);
});

test('Coming up sur PC : « All » au chargement, cartes côte à côte, events en vente en tête', async () => {
  const p = await page({ viewport: { width: 1440, height: 900 }, hasTouch: false });
  await ouvrir(p); await p.waitForTimeout(300);
  assert.equal(await p.getAttribute('#ac-cfl [data-f="all"]', 'aria-pressed'), 'true');
  const n = await p.$$eval('#ac-board .rowb', l => l.filter(e => !e.hidden).length);
  assert.equal(n, 6);
  assert.equal(await p.$eval('#ac-board .rowb:not([hidden])', e => e.id), 'ev-portimao');
  assert.deepEqual(p.errs, []);
});

test('FAQ : une question affiche sa réponse', async () => {
  const p = await page();
  await ouvrir(p); await p.waitForTimeout(300);
  /* au centre de l'écran : hors de la zone où la barre du bas glisse */
  await p.evaluate(() => document.querySelector('#faq .mk-chat-q button').scrollIntoView({ block: 'center' }));
  /* la discussion glisse en apparaissant : cliquer seulement une fois l'animation finie, sinon le clic peut tomber à côté */
  await p.waitForFunction(() => { const s = getComputedStyle(document.querySelector('#faq .mk-chat')); return s.opacity === '1' && s.transform === 'none'; });
  await p.locator('#faq .mk-chat-q button').first().click();
  await p.waitForFunction(() => /A premier event company/.test(document.querySelector('#faq .mk-chat-m').textContent), null, { timeout: 10000 });
  assert.ok(!(await p.isVisible('#faq .mk-chat-qa')), 'liste sans JS cachée');
  assert.deepEqual(p.errs, []);
});

test('reduced-motion : rien ne bouge', async () => {
  const p = await page({ reducedMotion: 'reduce' });
  await ouvrir(p); await p.waitForTimeout(400);
  for (const y of [800, 2000, 3200, 4400]) { await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(250); }
  await p.waitForTimeout(800);
  const n = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && !a.effect.target.closest('footer') && !(Number(a.effect.getTiming().duration) <= 1)) /* transitions de 0,01 ms (mouvement réduit) : invisibles, parfois saisies en cours sous charge */.map(a => a.effect.target.className + ':' + (a.animationName || a.transitionProperty)));
  assert.deepEqual(n, []);
  const tr = await p.evaluate(() => document.querySelector('.ac .bt2').style.transform);
  assert.ok(!tr || /translate3d\(-?\d+(\.\d+)?px, 0px, 0px\)/.test(tr));
  assert.deepEqual(p.errs, []);
});

test('Tear to reserve : glisser le talon mène à /afriskii', async () => {
  const p = await page();
  await ouvrir(p); await p.waitForTimeout(300);
  const ps = p.locator('#ac-tks a.ps').first();
  await ps.scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  const bb = await ps.boundingBox();
  await p.mouse.move(bb.x + 30, bb.y + bb.height / 2); await p.mouse.down();
  for (let i = 1; i <= 10; i++) await p.mouse.move(bb.x + 30 + i * 22, bb.y + bb.height / 2);
  await Promise.all([p.waitForURL(/\/afriskii$/, { waitUntil: 'commit' }), p.mouse.up()]);
});

const auFormulaire = async p => { await p.locator('#ac-jf').scrollIntoViewIfNeeded(); await p.waitForTimeout(700); };

test('liste : vide, incomplet, puis sign-up avec l\'e-mail repris', async () => {
  const p = await page();
  await ouvrir(p); await auFormulaire(p);
  await p.click('#ac-jf button[type="submit"]');
  assert.equal((await p.textContent('#ac-jm')).trim(), 'Enter your email to get on the list.');
  assert.equal(await p.getAttribute('#ac-je', 'aria-invalid'), 'true');
  await p.fill('#ac-je', 'a@b'); await p.locator('#ac-je').blur();
  assert.equal((await p.textContent('#ac-jm')).trim(), 'Check the email: it looks incomplete.');
  await p.fill('#ac-je', 'keisha@mail.com');
  assert.equal((await p.textContent('#ac-jm')).trim(), '', 'message effacé pendant la saisie');
  await Promise.all([p.waitForURL(/\/sign-up$/), p.click('#ac-jf button[type="submit"]')]);
  assert.equal(await p.inputValue('#email'), 'keisha@mail.com');
});

test('liste : sans JavaScript → /sign-up sans e-mail dans l\'adresse', async () => {
  const p = await page({ javaScriptEnabled: false });
  await ouvrir(p); await auFormulaire(p);
  await p.fill('#ac-je', 'a@b.co');
  await Promise.all([p.waitForURL(u => u.pathname !== '/', { waitUntil: 'commit' }), p.click('#ac-jf button[type="submit"]')]);
  const u = new URL(p.url());
  assert.equal(u.pathname, '/sign-up');
  assert.ok(!decodeURIComponent(u.href).includes('@'));
});

test('liste : stockage interdit → navigation sans erreur', async () => {
  const p = await page();
  await p.addInitScript(() => Object.defineProperty(window, 'sessionStorage', { get() { throw new Error('denied'); } }));
  await ouvrir(p); await auFormulaire(p);
  await p.fill('#ac-je', 'keisha@mail.com');
  await Promise.all([p.waitForURL(/\/sign-up$/, { waitUntil: 'commit' }), p.click('#ac-jf button[type="submit"]')]);
  assert.deepEqual(p.errs.filter(e => !/plausible|fetch|network/i.test(e)), []);
});

test('liste : aucun e-mail envoyé à Plausible', async () => {
  const p = await page();
  const appels = [];
  await p.exposeFunction('__pl', a => appels.push(a));
  await p.addInitScript(() => { window.plausible = (...a) => window.__pl(JSON.stringify(a)); Object.defineProperty(window, 'plausible', { writable: false, value: window.plausible }); });
  await ouvrir(p); await auFormulaire(p);
  await p.click('#ac-chips button:nth-child(2)');
  await p.fill('#ac-je', 'keisha@mail.com');
  await Promise.all([p.waitForURL(/\/sign-up$/, { waitUntil: 'commit' }), p.click('#ac-jf button[type="submit"]')]);
  assert.ok(appels.some(a => a.includes('home_signup')), 'événement envoyé : ' + appels.join(' | '));
  assert.ok(appels.every(a => !a.includes('@')), appels.join(' | '));
});

test('liste : les choix cochés sont suivis quel que soit leur libellé (modifiable dans l’admin)', async () => {
  const p = await page();
  const appels = [];
  await p.exposeFunction('__pl', a => appels.push(a));
  await p.addInitScript(() => { window.plausible = (...a) => window.__pl(JSON.stringify(a)); Object.defineProperty(window, 'plausible', { writable: false, value: window.plausible }); });
  await ouvrir(p); await auFormulaire(p);
  await p.click('#ac-chips button:nth-child(3)');
  await p.fill('#ac-je', 'keisha@mail.com');
  await Promise.all([p.waitForURL(/\/sign-up$/, { waitUntil: 'commit' }), p.click('#ac-jf button[type="submit"]')]);
  const ev = appels.find(a => a.includes('home_signup'));
  assert.ok(ev && ev.includes('Destinations'), appels.join(' | '));
});

for (const width of [375, 1280]) test(`accueil : textes ≥ 12 px et cibles ≥ 44 px à ${width} px`, async () => {
  const p = await page({ viewport: { width, height: 800 }, hasTouch: width < 500 });
  await ouvrir(p); await p.waitForTimeout(400);
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 700) { await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(120); }
  await p.waitForTimeout(600);
  const r = await p.evaluate(() => {
    const vu = e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    return {
      petits: [...document.querySelectorAll('main *')].filter(e => vu(e) && !e.closest('[aria-hidden="true"]') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.className + ':' + e.textContent.trim().slice(0, 20)),
      cibles: [...document.querySelectorAll('main a, main button, main input, main summary')].filter(e => { if (!vu(e)) return false; const b = e.getBoundingClientRect(); return b.height < 44 || b.width < 44; }).map(e => e.className + ':' + (e.textContent.trim().slice(0, 20) || e.id) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)),
    };
  });
  assert.deepEqual(r.petits, [], 'texte sous 12 px');
  assert.deepEqual(r.cibles, [], 'cible sous 44 px');
});

for (const width of [390, 1440]) test(`accueil : boutons du haut alignés sur le titre, pas collés au bord à ${width} px`, async () => {
  const p = await page({ viewport: { width, height: 900 } });
  await ouvrir(p); await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({ titre: document.querySelector('.hero h1').getBoundingClientRect().left, bt: document.querySelector('.hero .bt').getBoundingClientRect(), vw: document.documentElement.clientWidth }));
  assert.ok(r.bt.left >= 16, 'marge gauche ' + r.bt.left);
  assert.ok(Math.abs(r.bt.left - r.titre) <= 2, 'aligné sur le titre : ' + r.bt.left + ' / ' + r.titre);
  assert.ok(r.vw - r.bt.right >= 16, 'marge droite ' + (r.vw - r.bt.right));
});

test('contraste : petits textes des billets et légendes ≥ 4,5:1', async () => {
  const p = await page();
  await ouvrir(p); await p.waitForTimeout(300);
  const r = await p.evaluate(() => {
    const lum = c => { let m = c.match(/[\d.]+/g).map(Number); if (c.startsWith('color(srgb')) m = m.map(v => v * 255); const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
    const fond = e => { while (e) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)/.test(c)) return c; e = e.parentElement; } };
    return [...document.querySelectorAll('.ac .pm .bdy .mono, .ac .nmb .cap')].map(e => { const a = lum(getComputedStyle(e).color), b = lum(fond(e)); return [e.textContent.trim().slice(0, 20), +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2)]; });
  });
  assert.ok(r.length >= 5, 'éléments trouvés (2 cartes voyages + 3 légendes)');
  assert.deepEqual(r.filter(([, c]) => c < 4.5), []);
});

test('clavier : Tab ne s\'arrête jamais sur un élément invisible', async () => {
  const p = await page({ viewport: { width: 1280, height: 800 }, hasTouch: false });
  await ouvrir(p); await p.waitForLoadState('load'); await p.waitForTimeout(300);
  const invisibles = [];
  const visible = () => { const e = document.activeElement; const b = e.getBoundingClientRect(); let x = e, vis = b.width > 0 && b.height > 0;
    while (x && vis) { const s = getComputedStyle(x); if (s.visibility === 'hidden' || +s.opacity < .5 || s.display === 'none') vis = false; x = x.parentElement; }
    const d = e.closest('.dtl'); if (d && !d.classList.contains('open')) vis = false; return vis; };
  for (let i = 0; i < 45; i++) {
    await p.keyboard.press('Tab');
    /* attente large : sous charge, la machine de test peut mettre plus d'une seconde à peindre */
    const ok = await p.waitForFunction(visible, null, { timeout: 5000 }).then(() => true, () => false);
    if (!ok) invisibles.push(await p.evaluate(() => document.activeElement.textContent.trim().slice(0, 20) || document.activeElement.tagName));
  }
  assert.deepEqual(invisibles, []);
});

test('animations en pause quand elles sont hors de l\'écran', async () => {
  const p = await page();
  await p.addInitScript(() => { window.__raf = 0; const o = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => o(t => { window.__raf++; f(t); }); });
  await ouvrir(p); await p.waitForTimeout(500);
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__raf = 0; }); await p.waitForTimeout(1000);
  const n = await p.evaluate(() => window.__raf);
  assert.ok(n < 10, n + ' images/s en bas de page');
});

test('téléphone : les photos de fond hors écran ne se téléchargent qu’en approchant', async () => {
  const p = await page();
  const vues = new Set();
  p.on('request', r => { if (/\/images\/.*\.(webp|jpe?g|png|avif)/.test(r.url())) vues.add(r.url()); });
  await p.goto(srv.url + '/', { waitUntil: 'load' }); await p.waitForTimeout(600);
  const auDebut = vues.size;
  assert.ok(auDebut <= 9, `au chargement : ${auDebut} images (attendu ≤ 9 : héros + section suivante)`);
  const sections = await p.$$eval('section', l => l.map((x, i) => i));
  for (const i of sections) {
    await p.evaluate(i => document.querySelectorAll('section')[i].scrollIntoView({ behavior: 'instant' }), i);
    await p.waitForFunction(i => !document.querySelectorAll('section')[i].querySelector('[data-bg], [data-bgi]'), i, { timeout: 8000 });
  }
  assert.equal(await p.locator('[data-bg], [data-bgi]').count(), 0, 'toutes les photos de fond posées');
  await p.waitForLoadState('networkidle');
  assert.ok(vues.size >= auDebut + 4, `après défilement : ${vues.size} images`);
  assert.deepEqual(p.errs, []);
});

test('menu de l’accueil : « FAQ » et « Events » mènent bien à leur section', async () => {
  for (const ancre of ['faq', 'events']) {
    const p = await page({ viewport: { width: 1280, height: 800 }, hasTouch: false });
    await p.goto(srv.url + '/', { waitUntil: 'load' });
    await p.click('#mk-mb');
    await p.locator(`#mk-menu a[href$="#${ancre}"]`).first().click();
    await p.waitForTimeout(1200); /* après la fermeture du menu et la restitution de la page */
    assert.ok(await p.evaluate(a => { const r = document.getElementById(a).getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }, ancre), ancre + ' visible');
    assert.equal(new URL(p.url()).hash, '#' + ancre);
    assert.deepEqual(p.errs, []);
  }
});
