import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };
const ouvrir = (p, h = '/afronation') => p.goto(srv.url + h, { waitUntil: 'domcontentloaded' });
const IDS = ['welcome-party', 'wet-dreams', 'french-connection', 'festival-kick-off', 'makena-boat-party', 'all-white-party', 'where-tall-people-meet', 'afro-beats-vs-amapiano', 'rnb-old-school', 'soca-reggaeton-kompa', 'sexiest-pre-game', 'red-flag-party', 'all-orange-day-party', 'closing-party'];

test('festival : titre, dates, 14 événements 2026 dans l\'ordre', async () => {
  const p = await page();
  await ouvrir(p);
  const r = await p.evaluate(() => ({
    h1: document.querySelector('main#main.fs h1').textContent.trim(), title: document.title,
    quand: document.querySelector('#top .fs-bp').getAttribute('aria-label'),
    ids: [...document.querySelectorAll('#recap .fs-ev')].map(e => e.dataset.id),
    jours: [...document.querySelectorAll('#recap .fs-jour')].map(j => [j.dataset.j, j.querySelectorAll('.fs-ev').length]),
    welcome: document.querySelector('#recap .fs-ev[data-id="welcome-party"]').textContent.replace(/\s+/g, ' '),
    wet: document.querySelector('#recap .fs-ev[data-id="wet-dreams"]').textContent.replace(/\s+/g, ' '),
    boat: document.querySelector('#recap .fs-ev[data-id="makena-boat-party"]').dataset.type,
    liens: [...document.querySelectorAll('#recap a.fs-ev, #recap .fs-ev a')].map(a => a.getAttribute('href')).filter(h => !/^\/events\/[a-z0-9-]+$/.test(h)).length,
    sections: ['top', 'programme', 'recap', 'gal', 'know', 'faq', 'guides', 'more'].map(id => !!document.getElementById(id)),
  }));
  assert.equal(r.h1, 'Makena returns to Portimão');
  assert.match(r.title, /Makena returns to Portimão/);
  assert.match(r.quand, /Jun 5–13, 2027/);
  assert.deepEqual(r.ids, IDS);
  assert.deepEqual(r.jours, [['2026-06-30', 1], ['2026-07-01', 2], ['2026-07-02', 3], ['2026-07-03', 2], ['2026-07-04', 2], ['2026-07-05', 2], ['2026-07-06', 2]]);
  assert.match(r.welcome, /10 PM/); assert.match(r.welcome, /Carvoeiro/);
  assert.match(r.wet, /12 PM – 6 PM/);
  assert.equal(r.boat, 'bateau');
  assert.equal(r.liens, 0, 'une carte ne mène qu\'à la page de sa soirée');
  assert.deepEqual(r.sections, [true, true, true, true, true, true, true, true]);
});

test('festival : aucune vente, aucun lien mort, voyages absents', async () => {
  const p = await page();
  await ouvrir(p);
  /* le pied de page commun garde le lien vers le profil Eventbrite de Makena (réseau social) : on contrôle le contenu de la page */
  const html = await p.evaluate(() => document.querySelector('main').outerHTML + document.querySelector('.mk-sb').outerHTML);
  for (const m of ['$', 'eventbrite', 'buy=1', 'All Access']) assert.ok(!html.toLowerCase().includes(m.toLowerCase()), 'contient ' + m);
  /* prix affichés : packages (#passes) et « From €15 » de chaque soirée 2027 ; nulle part ailleurs */
  const prix = await p.evaluate(() => { const m = document.querySelector('main').cloneNode(true); m.querySelectorAll('.fs-px, #passes').forEach(x => x.remove()); return m.outerHTML.includes('€'); });
  assert.equal(prix, false, '€ hors des packages et des pastilles « From »');
  const hrefs = await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')))].filter(h => h.startsWith('/') && !h.startsWith('//')));
  for (const h of hrefs) { const r = await fetch(srv.url + h.split('#')[0]); assert.equal(r.status, 200, h); }
  const more = await p.evaluate(() => document.getElementById('more').textContent);
  assert.ok(!/Afriskii|Jamaica/.test(more));
});

test('festival en vente : « Get a pass » vers les packages, suivi Plausible, données structurées', async () => {
  const p = await page();
  await ouvrir(p);
  const r = await p.evaluate(() => ({
    cta: [...document.querySelectorAll('a[data-mk-ev="fest_passes"]')].map(a => [a.getAttribute('href'), a.dataset.s, a.textContent.trim()]),
    ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent)),
    og: document.querySelector('meta[property="og:image"]').content, can: document.querySelector('link[rel=canonical]').href,
  }));
  assert.deepEqual(r.cta, [['#passes', 'portimao', 'Get a pass'], ['#passes', 'portimao', 'Get a pass']]);
  const ev = r.ld.find(x => x['@type'] === 'Event');
  assert.equal(ev.startDate, '2027-06-05'); assert.equal(ev.endDate, '2027-06-13');
  assert.equal(ev.location.address.addressLocality, 'Portimão');
  assert.match(r.og, /partage-portimao\.jpg$/);
  assert.equal(r.can, 'https://makenaevents.com/afronation');
});

const visibles = p => p.evaluate(() => [...document.querySelectorAll('#recap .fs-ev')].filter(e => e.getClientRects().length).map(e => e.dataset.id));

test('festival : compte à rebours juste, puis masqué après la date', async () => {
  const p = await page();
  await p.addInitScript(() => { window.__fsNow = new Date('2026-12-09T23:00:00Z').getTime(); });
  await ouvrir(p); await p.waitForFunction(() => !document.querySelector('.fs-cd').hidden);
  assert.equal(await p.textContent('.fs-cd [data-u="d"]'), '177');
  const q = await page();
  await q.addInitScript(() => { window.__fsNow = new Date('2027-06-06T00:00:00').getTime(); });
  await ouvrir(q); await q.waitForTimeout(300);
  assert.equal(await q.isVisible('.fs-cd'), false);
  assert.equal(await q.isVisible('.fs-bp'), true);
  assert.deepEqual([...p.errs, ...q.errs], []);
});

test('festival : onglets par jour, puis retour à « All » au clavier', async () => {
  const p = await page();
  await ouvrir(p); await p.waitForFunction(() => !document.querySelector('#recap .fs-seg').hidden);
  await p.click('#recap .fs-seg [data-j="2026-07-02"]');
  assert.deepEqual(await visibles(p), ['festival-kick-off', 'makena-boat-party', 'all-white-party']);
  assert.equal(await p.getAttribute('#recap .fs-seg [data-j="2026-07-02"]', 'aria-pressed'), 'true');
  assert.equal(await p.getAttribute('#recap .fs-seg [data-j=""]', 'aria-pressed'), 'false');
  await p.focus('#recap .fs-seg [data-j=""]'); await p.keyboard.press('Enter');
  assert.equal((await visibles(p)).length, 14);
  assert.equal(await p.getAttribute('#recap .fs-seg [data-j=""]', 'aria-pressed'), 'true');
  assert.deepEqual(p.errs, []);
});

test('festival : sans JavaScript, tout est lisible', async () => {
  const p = await page({ javaScriptEnabled: false });
  await ouvrir(p);
  assert.equal((await visibles(p)).length, 14);
  assert.equal(await p.isVisible('.fs-seg'), false);
  assert.equal(await p.isVisible('.fs-cd'), false);
  assert.equal(await p.isVisible('.fs-bp'), true);
});

test('festival : « Get a pass » envoie fest_passes à Plausible', async () => {
  const p = await page();
  await p.addInitScript(() => { window.__ev = []; window.plausible = (n, o) => window.__ev.push([n, o && o.props]); });
  await ouvrir(p);
  await p.click('#top a[data-mk-ev="fest_passes"]');
  assert.deepEqual(await p.evaluate(() => window.__ev), [['fest_passes', { s: 'portimao' }]]);
});

/* contraste WCAG entre la couleur du texte et le premier fond opaque en remontant */
const qualite = p => p.evaluate(() => {
  const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const fond = el => { for (let n = el; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.length === 3 || c[3] > .9) return c.slice(0, 3); } return [244, 237, 226]; };
  const ratio = el => { const a = lum(rgb(getComputedStyle(el).color)), b = lum(fond(el)); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); };
  const vis = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const textes = [...document.querySelectorAll('main *, .mk-sb *')].filter(el => vis(el) && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()));
  const petits = textes.filter(el => parseFloat(getComputedStyle(el).fontSize) < 12).map(el => el.className || el.tagName);
  /* l'onglet choisi est lisible sur la bulle noire qui glisse derrière lui (élément frère) */
  const faibles = textes.filter(el => !el.closest('.fs-ph') && !el.closest('.fs-seg [aria-pressed="true"]') && ratio(el) < 4.5).map(el => (el.className || el.tagName) + ' ' + ratio(el).toFixed(2));
  const cibles = [...document.querySelectorAll('main a.mk-btn, main button, main summary, .fs-gd, .fs-nx, .mk-sb a')].filter(vis);
  /* arrondi : une animation en cours donne 43,9995 px pour une cible de 44 px */
  const bas = cibles.filter(el => Math.round(el.getBoundingClientRect().height * 10) / 10 < 44).map(el => el.textContent.trim().slice(0, 20));
  return { ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, petits, faibles, bas };
});

test('festival : pas de débordement, textes ≥ 12 px, cibles ≥ 44 px, contrastes AA', async () => {
  for (const width of [320, 375, 1280]) {
    const p = await page({ viewport: { width, height: 800 } });
    await ouvrir(p); await p.evaluate(() => document.fonts.ready);
    await p.evaluate(() => document.querySelectorAll('.fs-rv').forEach(e => e.classList.add('in'))); await p.waitForTimeout(100);
    const r = await qualite(p);
    assert.equal(r.ov, 0, width + ' : débordement');
    assert.deepEqual(r.petits, [], width + ' : textes trop petits');
    assert.deepEqual(r.faibles, [], width + ' : contrastes');
    assert.deepEqual(r.bas, [], width + ' : cibles trop basses');
    assert.deepEqual(p.errs, []);
  }
});

test('festival : reduced-motion coupe animations et transitions', async () => {
  const p = await page({ reducedMotion: 'reduce' });
  await ouvrir(p); await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({
    anims: document.getAnimations().filter(a => a.playState === 'running').length,
    /* un fondu d'opacité reste permis ; tout mouvement (transform, all) doit être coupé */
    lentes: [...document.querySelectorAll('body *')].filter(el => { const s = getComputedStyle(el), pr = s.transitionProperty.split(','), du = s.transitionDuration.split(',');
      return pr.some((x, i) => /transform|all/.test(x) && parseFloat(du[i] || du[0]) > .01); }).length,
    cachees: [...document.querySelectorAll('.fs-rv')].filter(e => getComputedStyle(e).opacity !== '1').length,
  }));
  assert.deepEqual(r, { anims: 0, lentes: 0, cachees: 0 });
});

test('festival : questions de la FAQ en encre, galerie qui laisse voir la photo suivante, pas de photo en double', async () => {
  const p = await page();
  await ouvrir(p); await p.evaluate(() => document.querySelectorAll('.fs-rv').forEach(e => e.classList.add('in')));
  const r = await p.evaluate(() => {
    const s = document.querySelector('#gal .fs-strip'), im = s.querySelectorAll('img');
    return {
      q: getComputedStyle(document.querySelector('#faq summary')).color,
      largeur: im[0].getBoundingClientRect().width / s.clientWidth, suivante: im[1].getBoundingClientRect().left < s.getBoundingClientRect().right,
      galerie: [...im].map(i => i.getAttribute('src')), haut: getComputedStyle(document.querySelector('.fs-ph')).backgroundImage,
    };
  });
  assert.equal(r.q, 'rgb(26, 20, 16)');
  assert.ok(r.largeur < .7, 'largeur ' + r.largeur.toFixed(2));
  assert.ok(r.suivante, 'photo suivante visible');
  assert.ok(!r.galerie.some(src => r.haut.includes(src)), 'photo du haut répétée dans la galerie');
});
