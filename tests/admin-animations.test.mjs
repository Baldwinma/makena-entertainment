// Admin : onglets du bas (bulle qui glisse d'un onglet à l'autre, icône active remplie et redessinée),
// arrivée animée des écrans, feuille « Plus » qui se ferme en douceur, bulle des sélecteurs FR/EN et thème.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

/** Écart entre le centre de la bulle et le centre de l'icône de l'onglet actif. */
const ecartBulle = p => p.evaluate(() => {
  const c = document.querySelector('.mka-nav-curseur').getBoundingClientRect();
  const i = [...document.querySelectorAll('.mka-nav [aria-current="page"] .mka-ico, .mka-nav .mka-on .mka-ico')].map(x => x.getBoundingClientRect()).find(r => r.width > 0);
  return { dx: Math.abs(c.left + c.width / 2 - (i.left + i.width / 2)), dy: Math.abs(c.top + c.height / 2 - (i.top + i.height / 2)), l: c.width, h: c.height };
});
const posee = async p => { for (let i = 0; i < 40; i++) { const e = await ecartBulle(p); if (e.dx < 2 && e.dy < 2) return e; await p.waitForTimeout(50); } return ecartBulle(p); };

test('téléphone : une seule bulle, posée sur l’onglet actif, qui glisse vers l’onglet choisi ; icône active remplie', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    const p = await ouvrirAdmin(nav, srv, { largeur: 375, contexte: { reducedMotion: 'no-preference' } });
    await p.waitForSelector('.mka-nav-curseur');
    assert.equal(await p.locator('.mka-nav-curseur').count(), 1);
    let e = await posee(p);
    assert.ok(e.dx < 2 && e.dy < 2, JSON.stringify(e));
    assert.ok(e.l >= 44 && Math.abs(e.l - e.h) < 1, 'bulle ronde ' + JSON.stringify(e));
    /* bulle pleine : orange uni, elle dépasse au-dessus de la barre, l'icône active est sombre dedans */
    const pleine = await p.evaluate(() => { const c = document.querySelector('.mka-nav-curseur'), n = document.querySelector('.mka-nav'); const i = [...document.querySelectorAll('.mka-nav [aria-current="page"] .mka-ico')].find(x => x.getBoundingClientRect().width > 0); return { fond: getComputedStyle(c).backgroundColor, depasse: n.getBoundingClientRect().top - c.getBoundingClientRect().top, ico: getComputedStyle(i).color }; });
    assert.equal(pleine.fond, 'rgb(255, 138, 31)');
    assert.ok(pleine.depasse > 8, JSON.stringify(pleine));
    assert.equal(pleine.ico, 'rgb(26, 15, 0)');
    /* la bulle glisse : une transition sur transform, et elle part de l'ancien onglet */
    assert.match(await p.evaluate(() => getComputedStyle(document.querySelector('.mka-nav-curseur')).transitionProperty), /transform/);
    const avant = await p.evaluate(() => document.querySelector('.mka-nav-curseur').getBoundingClientRect().left);
    /* position lue dans le même tour que le clic : une machine chargée ne laisse pas la transition finir avant la mesure */
    const depart = await p.evaluate(() => {
      /* l'attribut d'arrivée s'enlève à la fin de l'animation : on note s'il a été posé, même si la mesure arrive après */
      window.__arrive = false;
      new MutationObserver(() => { if (document.querySelector('#mka-main')?.hasAttribute('data-ad-arrive')) window.__arrive = true; }).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['data-ad-arrive'] });
      document.querySelector('.mka-nav a[data-ad-ecran="ventes"]').click(); return document.querySelector('.mka-nav-curseur').getBoundingClientRect().left; });
    await p.waitForSelector('.mka-nav a[data-ad-ecran="ventes"][aria-current="page"]');
    e = await posee(p);
    assert.ok(e.dx < 2, JSON.stringify(e));
    const apres = await p.evaluate(() => document.querySelector('.mka-nav-curseur').getBoundingClientRect().left);
    assert.ok(apres > avant + 40, `${avant} → ${apres}`);
    assert.ok(depart < apres - 1, `la bulle part de l’ancien onglet (${depart} → ${apres})`);
    /* les icônes des autres onglets restent à leur place, sans fond */
    await p.waitForFunction(() => [...document.querySelectorAll('.mka-nav a[data-ad-ecran]:not([aria-current="page"]) .mka-ico')].every(i => /none|matrix\(1, 0, 0, 1, 0, 0\)/.test(getComputedStyle(i).transform)));
    const autres = await p.evaluate(() => [...document.querySelectorAll('.mka-nav a[data-ad-ecran]:not([aria-current="page"])')].filter(a => a.getBoundingClientRect().width > 0).map(a => ({ k: a.dataset.adEcran, o: Number(getComputedStyle(a.querySelector('.mka-ico-fond')).opacity), t: getComputedStyle(a.querySelector('.mka-ico')).transform })));
    for (const f of autres) { assert.equal(f.o, 0, f.k); assert.match(f.t, /none|matrix\(1, 0, 0, 1, 0, 0\)/, f.k); }
    /* l'écran arrive avec une animation */
    assert.equal(await p.evaluate(() => window.__arrive || document.querySelector('#mka-main').hasAttribute('data-ad-arrive')), true);
    /* « Plus » : la bulle se pose sur Plus quand l'écran courant y est rangé, la feuille se ferme en douceur */
    await p.click('[data-ad-plus]'); await p.waitForSelector('#mka-feuille.mka-ouvert');
    assert.match(await p.evaluate(() => getComputedStyle(document.querySelector('#mka-feuille')).transitionProperty), /opacity|background/);
    await p.click('#mka-feuille a[href="#/comptes"]');
    await p.waitForSelector('#mka-feuille', { state: 'hidden' });
    await p.waitForSelector('[data-ad-plus].mka-on');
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
    await p.waitForSelector('.mka-nav-curseur');
    const cadre = () => p.evaluate(() => { const c = document.querySelector('.mka-nav-curseur').getBoundingClientRect(), a = document.querySelector('.mka-nav [aria-current="page"]').getBoundingClientRect(); return Math.abs(c.top - a.top) + Math.abs(c.height - a.height) + Math.abs(c.left - a.left); });
    await p.waitForFunction(() => { const c = document.querySelector('.mka-nav-curseur').getBoundingClientRect(), a = document.querySelector('.mka-nav [aria-current="page"]').getBoundingClientRect(); return Math.abs(c.top - a.top) < 2; });
    assert.ok(await cadre() < 4);
    await p.click('.mka-nav a[data-ad-ecran="reglages"]');
    await p.waitForSelector('.mka-nav a[data-ad-ecran="reglages"][aria-current="page"]');
    await p.waitForFunction(() => { const c = document.querySelector('.mka-nav-curseur').getBoundingClientRect(), a = document.querySelector('.mka-nav [aria-current="page"]').getBoundingClientRect(); return Math.abs(c.top - a.top) < 2; });
    assert.ok(await cadre() < 4);
    /* sélecteurs FR/EN et thème : une bulle (::before) qui glisse sous le bouton choisi */
    const bulle = sel => p.evaluate(s => { const g = document.querySelector(s), b = getComputedStyle(g, '::before'); return { l: parseFloat(b.width), t: b.transitionProperty, x: new DOMMatrixReadOnly(b.transform).m41 }; }, sel);
    const a = await bulle('.mka-tete .mka-theme');
    assert.ok(a.l >= 40, JSON.stringify(a)); assert.match(a.t, /transform/);
    await p.click('.mka-tete [data-ad-theme-bt="clair"]');
    await p.waitForFunction(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.mka-tete .mka-theme'), '::before').transform).m41 > 30);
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
    await p.waitForSelector('.mka-nav-curseur');
    const r = await p.evaluate(() => ({ c: getComputedStyle(document.querySelector('.mka-nav-curseur')).transitionDuration, m: getComputedStyle(document.querySelector('#mka-main > *')).animationName, i: getComputedStyle(document.querySelector('.mka-nav [aria-current="page"] .mka-ico-trait')).animationName }));
    assert.match(r.c, /^0s/); assert.equal(r.m, 'none'); assert.equal(r.i, 'none');
    const e = await posee(p);
    assert.ok(e.dx < 2, JSON.stringify(e));
    await p.close();
  } finally { await nav.close(); await srv.close(); }
});
