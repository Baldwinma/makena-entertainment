// Admin : onglets du bas (bulle qui glisse d'un onglet à l'autre, icône active remplie et redessinée),
// arrivée animée des écrans, feuille « Plus » qui se ferme en douceur, bulle des sélecteurs FR/EN et thème.
import { test } from 'node:test';
import assert from 'node:assert/strict';

/** Écart entre le centre de la bulle et le centre de l'icône de l'onglet actif. */
const ecartBulle = p => p.evaluate(() => {
  const c = document.querySelector('.ad-nav-curseur').getBoundingClientRect();
  const i = [...document.querySelectorAll('.ad-nav [aria-current="page"] .ad-ico, .ad-nav .ad-on .ad-ico')].map(x => x.getBoundingClientRect()).find(r => r.width > 0);
  return { dx: Math.abs(c.left + c.width / 2 - (i.left + i.width / 2)), dy: Math.abs(c.top + c.height / 2 - (i.top + i.height / 2)), l: c.width, h: c.height };
});
const posee = async p => { for (let i = 0; i < 40; i++) { const e = await ecartBulle(p); if (e.dx < 2 && e.dy < 2) return e; await p.waitForTimeout(50); } return ecartBulle(p); };

test('téléphone : une seule bulle, posée sur l’onglet actif, qui glisse vers l’onglet choisi ; icône active remplie', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const p = await ouvrirAdmin(nav, srv, { largeur: 375, contexte: { reducedMotion: 'no-preference' } });
    await p.waitForSelector('.ad-nav-curseur');
    assert.equal(await p.locator('.ad-nav-curseur').count(), 1);
    let e = await posee(p);
    assert.ok(e.dx < 2 && e.dy < 2, JSON.stringify(e));
    assert.ok(e.l >= 44 && e.h >= 28, JSON.stringify(e));
    /* la bulle glisse : une transition sur transform, et elle part de l'ancien onglet */
    assert.match(await p.evaluate(() => getComputedStyle(document.querySelector('.ad-nav-curseur')).transitionProperty), /transform/);
    const avant = await p.evaluate(() => document.querySelector('.ad-nav-curseur').getBoundingClientRect().left);
    await p.click('.ad-nav a[data-ad-ecran="ventes"]');
    await p.waitForSelector('.ad-nav a[data-ad-ecran="ventes"][aria-current="page"]');
    const depart = await p.evaluate(() => document.querySelector('.ad-nav-curseur').getBoundingClientRect().left);
    e = await posee(p);
    assert.ok(e.dx < 2, JSON.stringify(e));
    const apres = await p.evaluate(() => document.querySelector('.ad-nav-curseur').getBoundingClientRect().left);
    assert.ok(apres > avant + 40, `${avant} → ${apres}`);
    assert.ok(depart < apres - 1, `la bulle part de l’ancien onglet (${depart} → ${apres})`);
    /* icône : fond teinté visible sur l'onglet actif seulement */
    const fonds = await p.evaluate(() => [...document.querySelectorAll('.ad-nav a[data-ad-ecran]')].filter(a => a.getBoundingClientRect().width > 0).map(a => ({ k: a.dataset.adEcran, o: Number(getComputedStyle(a.querySelector('.ad-ico-fond')).opacity), cible: Number(a.getAttribute('aria-current') === 'page') })));
    await p.waitForFunction(() => Number(getComputedStyle(document.querySelector('.ad-nav [aria-current="page"] .ad-ico-fond')).opacity) > 0.1);
    for (const f of fonds.filter(f => !f.cible)) assert.equal(f.o, 0, f.k);
    /* l'écran arrive avec une animation */
    assert.equal(await p.evaluate(() => document.querySelector('#ad-main').hasAttribute('data-ad-arrive')), true);
    /* « Plus » : la bulle se pose sur Plus quand l'écran courant y est rangé, la feuille se ferme en douceur */
    await p.click('[data-ad-plus]'); await p.waitForSelector('#ad-feuille.ad-ouvert');
    assert.match(await p.evaluate(() => getComputedStyle(document.querySelector('#ad-feuille')).transitionProperty), /opacity|background/);
    await p.click('#ad-feuille a[href="#/comptes"]');
    await p.waitForSelector('#ad-feuille', { state: 'hidden' });
    await p.waitForSelector('[data-ad-plus].ad-on');
    e = await posee(p);
    assert.ok(e.dx < 2, JSON.stringify(e));
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
    assert.deepEqual(p.errs, []);
    await p.close();
  } finally { await nav.close(); await srv.close(); }
});

test('ordinateur : la bulle suit le lien actif du tiroir ; sélecteur de thème avec bulle qui glisse', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const p = await ouvrirAdmin(nav, srv, { largeur: 1280, contexte: { reducedMotion: 'no-preference' } });
    await p.waitForSelector('.ad-nav-curseur');
    const cadre = () => p.evaluate(() => { const c = document.querySelector('.ad-nav-curseur').getBoundingClientRect(), a = document.querySelector('.ad-nav [aria-current="page"]').getBoundingClientRect(); return Math.abs(c.top - a.top) + Math.abs(c.height - a.height) + Math.abs(c.left - a.left); });
    await p.waitForFunction(() => { const c = document.querySelector('.ad-nav-curseur').getBoundingClientRect(), a = document.querySelector('.ad-nav [aria-current="page"]').getBoundingClientRect(); return Math.abs(c.top - a.top) < 2; });
    assert.ok(await cadre() < 4);
    await p.click('.ad-nav a[data-ad-ecran="reglages"]');
    await p.waitForSelector('.ad-nav a[data-ad-ecran="reglages"][aria-current="page"]');
    await p.waitForFunction(() => { const c = document.querySelector('.ad-nav-curseur').getBoundingClientRect(), a = document.querySelector('.ad-nav [aria-current="page"]').getBoundingClientRect(); return Math.abs(c.top - a.top) < 2; });
    assert.ok(await cadre() < 4);
    /* sélecteurs FR/EN et thème : une bulle (::before) qui glisse sous le bouton choisi */
    const bulle = sel => p.evaluate(s => { const g = document.querySelector(s), b = getComputedStyle(g, '::before'); return { l: parseFloat(b.width), t: b.transitionProperty, x: new DOMMatrixReadOnly(b.transform).m41 }; }, sel);
    const a = await bulle('.ad-tete .ad-theme');
    assert.ok(a.l >= 40, JSON.stringify(a)); assert.match(a.t, /transform/);
    await p.click('.ad-tete [data-ad-theme-bt="clair"]');
    await p.waitForFunction(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.ad-tete .ad-theme'), '::before').transform).m41 > 30);
    assert.deepEqual(p.errs, []);
    await p.close();
  } finally { await nav.close(); await srv.close(); }
});

test('animations réduites : aucune glissade ni arrivée animée', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const p = await ouvrirAdmin(nav, srv, { largeur: 375, contexte: { reducedMotion: 'reduce' } });
    await p.waitForSelector('.ad-nav-curseur');
    const r = await p.evaluate(() => ({ c: getComputedStyle(document.querySelector('.ad-nav-curseur')).transitionDuration, m: getComputedStyle(document.querySelector('#ad-main > *')).animationName, i: getComputedStyle(document.querySelector('.ad-nav [aria-current="page"] .ad-ico-trait')).animationName }));
    assert.match(r.c, /^0s/); assert.equal(r.m, 'none'); assert.equal(r.i, 'none');
    const e = await posee(p);
    assert.ok(e.dx < 2, JSON.stringify(e));
    await p.close();
  } finally { await nav.close(); await srv.close(); }
});
