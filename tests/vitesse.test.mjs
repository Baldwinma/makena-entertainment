import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, serveur, RACINE, rendu } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const lire = f => readFileSync(join(RACINE, f), 'utf8');

test('vitesse : polices servies par le site, aucune requête à Google Fonts', async () => {
  assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(await rendu('/')), 'accueil');
  assert.ok(!/fonts\.(googleapis|gstatic)\.com/.test(lire('maquettes/socle/index.html')), 'maquette du socle');
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const hotes = [];
  p.on('request', r => hotes.push(new URL(r.url()).host));
  await p.goto(srv.url + '/', { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  assert.ok(!hotes.some(h => /fonts\.(googleapis|gstatic)/.test(h)));
  const ok = await p.evaluate(() => Promise.all(['700 16px "Unbounded Titres"', '500 16px "Unbounded Titres"', '600 16px Unbounded', '400 16px "DM Sans"', '700 16px "DM Sans"', '400 16px "DM Mono"'].map(f => document.fonts.load(f).then(l => l.length > 0))));
  assert.deepEqual(ok, [true, true, true, true, true, true]);
  for (const f of ['assets/socle/socle.css', 'assets/accueil/accueil.css', 'assets/socle/polices.css', '404.html', 'netlify/functions/lib/site/rendu.mjs', 'netlify/functions/lib/site/modeles/deco.mjs']) assert.ok(!/Bricolage/i.test(lire(f)), f + ' : titres en Unbounded');
  assert.match(lire('assets/socle/polices.css'), /font-family: 'Unbounded Titres';[^}]*size-adjust: 68%/, 'titres réduits pour garder la largeur des anciens');
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('h3')).fontFamily.split(',')[0].replace(/["']/g, '')), 'Unbounded Titres');
  assert.match(await rendu('/'), /rel="preload" as="font"[^>]*unbounded-[^"]*latin\.woff2/);
  for (const f of ['assets/socle/socle.css', 'assets/accueil/accueil.css', 'assets/socle/polices.css', '404.html']) assert.ok(!/Instrument Sans/.test(lire(f)), f + ' : texte en DM Sans');
  assert.equal(await p.evaluate(() => getComputedStyle(document.body).fontFamily.split(',')[0].replace(/["']/g, '')), 'DM Sans');
  for (const m of lire('assets/socle/polices.css').matchAll(/url\((\/assets\/socle\/polices\/[^)]+)\)/g)) assert.ok(statSync(join(RACINE, m[1])).size > 0, m[1]);
  assert.match(lire('assets/socle/polices/LICENCE.txt'), /SIL Open Font License/);
});

test('vitesse : image du haut préchargée en priorité, version légère sur mobile', async () => {
  const h = await rendu('/');
  assert.match(h, /<link rel="preload" as="image" href="\/images\/accueil\/hero-800\.webp" media="\(max-width: 767\.98px\)" fetchpriority="high">/);
  assert.match(h, /<link rel="preload" as="image" href="\/images\/accueil\/hero\.webp" media="\(min-width: 768px\)" fetchpriority="high">/);
  assert.ok(statSync(join(RACINE, 'images/accueil/hero-800.webp')).size < 70000);
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const imgs = [];
  p.on('request', r => { if (/\/images\/accueil\/hero/.test(r.url())) imgs.push(r.url().split('/').pop()); });
  await p.goto(srv.url + '/', { waitUntil: 'load' });
  assert.deepEqual([...new Set(imgs)], ['hero-800.webp']);
});

test('vitesse : pas de voile de grain fixe sur toute la page', async () => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await p.goto(srv.url + '/', { waitUntil: 'load' });
  const c = await p.evaluate(() => getComputedStyle(document.querySelector('main.ac'), '::after').content);
  assert.ok(c === 'none' || c === 'normal', 'pseudo-élément ::after absent : ' + c);
});

const premiere = p => p.evaluate(() => { const s = document.querySelector('#pl .pg2'); return { dt: +getComputedStyle(s.querySelector('.dt')).opacity, ph: s.querySelectorAll('.ph, img').length, n: s.querySelector('.cnt b').textContent }; });

test('lisibilité : « Past events » dévoile la première édition au fur et à mesure du défilement', async () => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await p.goto(srv.url + '/', { waitUntil: 'load' });
  assert.equal((await premiere(p)).n, '0');
  await p.evaluate(() => { const r = document.querySelector('#pl .pg2').getBoundingClientRect(); scrollTo({ top: scrollY + r.top - innerHeight * .2, behavior: 'instant' }); });
  await p.waitForTimeout(1600);
  assert.deepEqual(await premiere(p), { dt: 1, ph: 0, n: '9' });
});

test('lisibilité : « Past events » lisible sans JavaScript', async () => {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false })).newPage();
  await p.goto(srv.url + '/', { waitUntil: 'load' });
  assert.deepEqual(await premiere(p), { dt: 1, ph: 0, n: '9' });
});

test('vitesse : le rail des éditions passées se remplit par transform, sans changer sa hauteur', async () => {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  await p.goto(srv.url + '/', { waitUntil: 'load' });
  await p.evaluate(() => { const r = document.getElementById('pb').getBoundingClientRect(); scrollTo({ top: scrollY + r.top + (r.height - innerHeight) / 2, behavior: 'instant' }); });
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => { const u = document.getElementById('rlf'); return { h: u.style.height, t: getComputedStyle(u).transform }; });
  assert.equal(r.h, '');
  assert.match(r.t, /^matrix\(1, 0, 0, 0\.\d+, 0, 0\)$/);
});

test('lisibilité : grands mots en couleur ≥ 3:1 sur leur fond', async () => {
  for (const width of [390, 1280]) {
    const p = await (await b.newContext({ viewport: { width, height: 844 } })).newPage();
    await p.goto(srv.url + '/', { waitUntil: 'load' });
    const r = await p.evaluate(() => {
      const lum = c => { let m = c.match(/[\d.]+/g).map(Number); if (c.startsWith('color(srgb')) m = m.map(v => v * 255); const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
      const fond = e => { while (e) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)/.test(c)) return c; e = e.parentElement; } };
      return [...document.querySelectorAll('.ac .gt, .ac h2 em, .ac .stm .it')].map(e => { const a = lum(getComputedStyle(e).color), b = lum(fond(e)); return [e.textContent.trim(), +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2)]; });
    });
    assert.ok(r.length >= 5, 'mots trouvés');
    assert.deepEqual(r.filter(([, c]) => c < 3), [], 'à ' + width + ' px');
  }
});

test('polices variables limitées aux graisses utilisées (400 à 700) : fichiers latins légers', async () => {
  const { statSync } = await import('node:fs');
  const taille = f => statSync(new URL('../assets/socle/polices/' + f, import.meta.url)).size;
  assert.ok(taille('dm-sans-400-700-latin.woff2') < 40000, 'DM Sans ' + taille('dm-sans-400-700-latin.woff2'));
  assert.ok(taille('unbounded-500-700-latin.woff2') < 40000, 'Unbounded ' + taille('unbounded-500-700-latin.woff2'));
});

test('thème : le petit script du <head> a une empreinte (cache d’un an), plus de /theme-init.js revalidé à chaque page', async () => {
  for (const html of [await rendu('/'), readFileSync(join(RACINE, '404.html'), 'utf8')]) {
    assert.match(html, /<script src="\/assets\/socle\/theme-init\.js\?v=[0-9a-f]{10}"><\/script>/);
    assert.doesNotMatch(html, /src="\/theme-init\.js"/);
  }
  assert.match(readFileSync(join(RACINE, '_redirects'), 'utf8'), /^\/theme-init\.js\s+\/assets\/socle\/theme-init\.js\s+301/m, 'anciennes pages en cache : redirection');
});
