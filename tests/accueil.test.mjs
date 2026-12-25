import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';

/* ancien champ e-mail de « Get on the list » (interrupteur de l'admin) : ces tests gardent son parcours */
const AC = JSON.parse(readFileSync(new URL('../donnees/pages/accueil.json', import.meta.url), 'utf8'));
const ancien = async k => (k === 'site:page:en:accueil' ? JSON.stringify({ ...AC, liste: { ...AC.liste, ancien: true } }) : enVente(k));

let srv, b;
before(async () => { srv = await serveur(ancien); b = await chromium.launch(); });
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

/* la FAQ a quitté l'accueil (le menu mène à /faq) : seuls les blocs encore présents sont visés */
test('accueil : /#events et /#join visibles', async () => {
  const p = await page();
  for (const h of ['events', 'join']) {
    await ouvrir(p, '/#' + h);
    /* la page y glisse en douceur : on attend l'arrivée, puis on vérifie qu'elle y reste */
    await p.waitForFunction(s => { const r = document.querySelector(s).getBoundingClientRect(), y = scrollY, fixe = window.yAvant === y; window.yAvant = y; return fixe && r.top < innerHeight && r.bottom > 0; }, '#' + h, { polling: 200 });
    await p.waitForTimeout(400);
    assert.ok(await dansVue(p, '#' + h), h + ' dans la vue');
  }
});

/* les cartes voyages (et leur talon « Reserve ») ont quitté l'accueil */
test('accueil : liens réels, aucune donnée d\'exemple', async () => {
  const p = await page();
  await ouvrir(p);
  assert.equal(await p.locator('a[href="#"]').count(), 0);
  const res = await p.$$eval('[data-ac-reserve]', l => l.map(a => a.getAttribute('href')));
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
  assert.ok(await p.isVisible('#join h2'));
});

test('accueil : head conservé', async () => {
  const p = await page();
  await ouvrir(p);
  assert.match(await p.title(), /Makena Entertainment/);
  assert.equal(await p.getAttribute('link[rel="canonical"]', 'href'), 'https://makenaevents.com/');
  assert.equal(await p.locator('script[type="application/ld+json"]').count(), 3, 'Organization + WebSite + événements');
  assert.equal(await p.locator('script[src="/stats/js/script.js"][data-api="/stats/api/event"]').count(), 1, 'Plausible servi depuis notre domaine');
  assert.equal(await p.locator('link[href*="styles.css"]').count(), 0, 'ancien CSS retiré');
});

const fixeNow = (p, iso) => p.addInitScript(t => { window.__acNow = new Date(t).getTime(); }, iso);

test('compte à rebours : jours avant Portimão', async () => {
  const p = await page();
  await fixeNow(p, '2026-12-09T23:00:00Z');
  await ouvrir(p); await p.waitForTimeout(300);
  assert.equal((await p.textContent('#ac-cd [data-u="d"]')).trim(), '177'); /* le second compte à rebours (#ac-cd2) a quitté l'accueil */
});

test('compte à rebours : date passée → 0, jamais négatif', async () => {
  const p = await page();
  await fixeNow(p, '2027-07-01T00:00:00');
  await ouvrir(p); await p.waitForTimeout(300);
  const v = await p.$$eval('#ac-cd [data-u], #ac-cd2 [data-u]', l => l.map(e => e.textContent.trim()));
  assert.ok(v.every(x => /^0+$/.test(x)), v.join(','));
});

test('Coming up : toutes les cartes visibles, events en vente en tête, sans filtre', async () => {
  const p = await page();
  await ouvrir(p); await p.waitForTimeout(300);
  assert.equal(await p.$$eval('#ac-cfl', l => l.length), 0);
  const villes = await p.$$eval('#ac-board .rowb', l => l.filter(e => !e.hidden).map(e => e.querySelector('.ev-ct').textContent));
  assert.equal(villes.length, 6);
  assert.equal(villes[0], 'Portimão', 'en vente en tête');
  assert.equal((await p.textContent('#ev-portimao .ev-ch')).trim(), 'On sale');
  assert.deepEqual(p.errs, []);
});

test('Coming up sur PC : cartes côte à côte, events en vente en tête', async () => {
  const p = await page({ viewport: { width: 1440, height: 900 }, hasTouch: false });
  await ouvrir(p); await p.waitForTimeout(300);
  const r = await p.$$eval('#ac-board .rowb', l => l.map(e => [e.id, Math.round(e.getBoundingClientRect().top)]));
  assert.equal(r.length, 6);
  assert.equal(r[0][0], 'ev-portimao');
  assert.equal(r[0][1], r[1][1], 'côte à côte');
  assert.deepEqual(p.errs, []);
});

// FAQ : a quitté l'accueil (page /faq, testée par questions.test.mjs) ; son test est retiré.

test('reduced-motion : rien ne bouge', async () => {
  const p = await page({ reducedMotion: 'reduce' });
  await ouvrir(p); await p.waitForTimeout(400);
  for (const y of [800, 2000, 3200, 4400]) { await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(250); }
  await p.waitForTimeout(800);
  const n = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && !a.effect.target.closest('footer') && !(Number(a.effect.getTiming().duration) <= 1) && !/^(background-color|color|border-color)$/.test(a.transitionProperty || '')) /* transitions de 0,01 ms (mouvement réduit) : invisibles, parfois saisies en cours sous charge ; fondu de couleur de l'en-tête : pas un mouvement */.map(a => a.effect.target.className + ':' + (a.animationName || a.transitionProperty)));
  assert.deepEqual(n, []);
  const tr = await p.evaluate(() => document.querySelector('.ac .bt2').style.transform);
  assert.ok(!tr || /translate3d\(-?\d+(\.\d+)?px, 0px, 0px\)/.test(tr));
  assert.deepEqual(p.errs, []);
});

// Tear to reserve : les cartes voyages ont quitté l'accueil ; test retiré.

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

/* les cartes voyages et les légendes de « Past events » ont quitté l'accueil : petits textes des billets « Coming up » et des chiffres clés */
test('contraste : petits textes des billets et légendes ≥ 4,5:1', async () => {
  const p = await page();
  await ouvrir(p); await p.waitForTimeout(300);
  const r = await p.evaluate(() => {
    const lum = c => { let m = c.match(/[\d.]+/g).map(Number); if (c.startsWith('color(srgb')) m = m.map(v => v * 255); const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
    const fond = e => { while (e) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)/.test(c)) return c; e = e.parentElement; } };
    return [...document.querySelectorAll('#ac-board .ev-dt, #ac-board .ev-sb, .ac .rc .lb')].map(e => { const a = lum(getComputedStyle(e).color), b = lum(fond(e)); return [e.textContent.trim().slice(0, 20), +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2)]; });
  });
  assert.ok(r.length >= 6, 'éléments trouvés (dates et sous-titres des billets, étiquettes des chiffres)');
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
    /* même sélecteur que accueil.js : fonds (data-bg, data-bgi) et photos de la galerie (img[data-src]) */
    await p.waitForFunction(i => !document.querySelectorAll('section')[i].querySelector('[data-bg], [data-bgi], img[data-src]'), i, { timeout: 8000 });
  }
  assert.equal(await p.locator('[data-bg], [data-bgi], img[data-src]').count(), 0, 'toutes les photos posées');
  await p.waitForLoadState('networkidle');
  assert.ok(vues.size >= auDebut + 4, `après défilement : ${vues.size} images`);
  assert.deepEqual(p.errs, []);
});

/* « FAQ » mène désormais à la page /faq : seul « Events » vise une section de l'accueil */
test('menu de l’accueil : « Events » mène bien à sa section', async () => {
  for (const ancre of ['events']) {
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

/* les photos d'en dessous ne prennent pas la connexion de celle du haut ; un geste du visiteur les fait partir tout de suite */
for (const geste of [false, true]) test(`ouverture : les photos d’en dessous attendent ${geste ? 'mais un geste les lance' : 'la photo du haut'}`, async () => {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  let lacher; const attente = new Promise(r => { lacher = r; });
  await p.route(/hero(-800)?\.webp/, async r => { await attente; await r.continue(); });
  await p.goto(srv.url + '/', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(700);
  const n = await p.locator('[data-bg], [data-bgi]').count();
  assert.ok(n > 0, 'elles attendent');
  assert.equal(await p.locator('.hero [data-bg]').count(), 0, 'la vignette du haut n’attend pas');
  assert.ok(await p.locator('.rowb[data-bgi]').count() > 0, 'cartes suivantes en attente');
  if (geste) await p.mouse.wheel(0, 200); else lacher();
  await p.waitForFunction(() => !document.querySelector('.rowb[data-bgi]'), null, { timeout: 2500 });
  lacher();
  await p.close();
});

/* photo de la première carte « Coming up » : visible dès l'ouverture, donc dans le HTML et préchargée, après la photo du haut */
test('Coming up : la photo de la première carte est dans le HTML et préchargée', async () => {
  const html = await (await fetch(srv.url + '/')).text();
  const carte = html.match(/<div id="ev-[^"]+" class="rowb"[^>]*>/);
  assert.ok(carte, 'première carte trouvée');
  assert.doesNotMatch(carte[0], /data-bgi=/, 'pas de chargement différé sur la première carte');
  const u = carte[0].match(/--bgi:url\(([^)]+)\)/);
  assert.ok(u, 'image posée directement : ' + carte[0]);
  assert.match(html, new RegExp(`<link rel="preload" as="image" href="${u[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}">`), 'préchargée, sans passer devant la photo du haut');
  const autres = html.match(/<div id="ev-[^"]+" class="rowb"[^>]*>/g).slice(1);
  assert.ok(autres.every(x => /data-bgi=/.test(x)), 'les autres cartes restent différées');
});

/* l'affiche d'une vidéo de galerie se télécharge dès l'ouverture : elle attend l'approche, comme la photo qu'elle couvre */
test('galerie : affiche des vidéos différée jusqu’à l’approche de la section', async () => {
  const { readFileSync } = await import('node:fs');
  const { enVente, serveur: serveur2 } = await import('./aide.mjs');
  const base = JSON.parse(readFileSync(new URL('../donnees/pages/accueil.json', import.meta.url), 'utf8'));
  const lire = async k => k === 'site:page:en:accueil' ? JSON.stringify({ ...base, galerie: base.galerie.map((g, i) => i ? g : { ...g, video: 'images/accueil/essai.mp4' }) }) : enVente(k);
  const s2 = await serveur2(lire);
  try {
    const html = await (await fetch(s2.url + '/')).text();
    const v = html.match(/<video class="mk-vd"[^>]*>/);
    assert.ok(v, 'vidéo de galerie rendue');
    assert.doesNotMatch(v[0], / poster=/, 'pas d’affiche chargée d’office');
    assert.match(v[0], /data-poster="[^"]+"/, 'affiche gardée pour plus tard');
    const p = await b.newPage({ viewport: { width: 375, height: 800 } });
    await p.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    await p.goto(s2.url + '/');
    assert.equal(await p.$eval('video.mk-vd', x => x.getAttribute('poster')), null, 'en haut de page : pas d’affiche');
    await p.evaluate(() => document.querySelector('video.mk-vd').closest('section').scrollIntoView({ behavior: 'instant' }));
    await p.waitForFunction(() => document.querySelector('video.mk-vd').getAttribute('poster'), null, { timeout: 5000 });
    await p.close();
  } finally { s2.close(); }
});
