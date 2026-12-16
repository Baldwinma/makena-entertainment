// Programme de la page destination (2026-12-13, maquette W4 + date) : chaque soirée a son tiroir de billets
// toujours ouvert (entrée, releases, − quantité +, Add to cart). Au premier ajout, une barre de paiement arrive en bas,
// repliée (total + Checkout) ; « Details » la déplie (une ligne par soirée, avec sa date). Les pages des soirées sont
// archivées : elles renvoient au programme de leur destination.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, toutVoir } from './aide.mjs';
import page from '../netlify/functions/page.mjs';
import { construire } from '../netlify/functions/sitemap.mjs';
import { lireIndex } from '../netlify/functions/lib/site/contenu.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const ouvrir = async (o = {}, chemin = '/afronation') => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...o }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'domcontentloaded' });
  await p.evaluate(() => localStorage.clear());
  await p.reload({ waitUntil: 'domcontentloaded' }); await toutVoir(p);
  return p;
};
const carte = id => `#programme .fs-ev[data-id="${id}"]`;

test('chaque soirée du programme a son tiroir ouvert : entrée, 4 releases, quantité, Add to cart, sans lien vers sa page', async () => {
  const p = await ouvrir();
  const r = await p.evaluate(() => [...document.querySelectorAll('#programme .fs-ev')].map(c => ({
    id: c.dataset.id,
    dr: !!c.querySelector('.fs-dr'),
    ga: c.querySelector('.fs-dr .fs-ga')?.textContent.trim(),
    rel: [...c.querySelectorAll('.fs-dr .fs-rl li:not([hidden])')].map(li => li.textContent.replace(/\s+/g, ' ').trim()),
    btn: c.querySelector('.fs-dr .fs-add')?.textContent.trim(),
    q: c.querySelector('.fs-dr output')?.textContent,
    lien: [...c.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => h.startsWith('/events/')),
    close: !!c.querySelector('.fs-dr [data-close], .fs-dr .fs-co-btn'),
  })));
  assert.equal(r.length, 13);
  for (const c of r) {
    assert.ok(c.dr, 'tiroir : ' + c.id);
    assert.match(c.ga, /^General admission · 18\+ with photo ID$/, c.id);
    assert.equal(c.rel.length, 4, c.id + ' : ' + c.rel.join('|'));
    assert.match(c.rel[0], /On sale.*€15/, c.id);
    assert.equal(c.btn, 'Add to cart');
    assert.equal(c.q, '1');
    assert.deepEqual(c.lien, [], 'plus de lien vers la page de la soirée : ' + c.id);
    assert.ok(!c.close, 'ni Close ni Checkout dans la carte');
  }
  assert.equal((await p.locator('.fs-cb').count()) > 0 && await p.locator('.fs-cb').isVisible(), false, 'pas de barre avant le premier ajout');
  assert.deepEqual(p.errs, []);
});

test('tiroir : − et + changent la quantité (1 à 10), cibles de 44 px, aucune quantité en stock affichée', async () => {
  const p = await ouvrir();
  const c = p.locator(carte('welcome-party'));
  await c.scrollIntoViewIfNeeded();
  const mi = c.locator('.fs-qm'), pl = c.locator('.fs-qp'), out = c.locator('.fs-dr output');
  assert.equal(await mi.isDisabled(), true, '− grisé à 1');
  await pl.click(); await pl.click();
  assert.equal(await out.textContent(), '3');
  await mi.click();
  assert.equal(await out.textContent(), '2');
  for (let i = 0; i < 12 && (await pl.getAttribute('aria-disabled')) !== 'true'; i++) await pl.click();
  assert.equal(await out.textContent(), '10', 'plafond 10');
  for (const l of [mi, pl, c.locator('.fs-add')]) {
    const bb = await l.boundingBox();
    assert.ok(bb.height >= 44 && bb.width >= 44, 'cible 44px : ' + JSON.stringify(bb));
  }
  const txt = await c.locator('.fs-dr').textContent();
  assert.doesNotMatch(txt, /left|remaining|restant/i);
});

test('Add to cart : « ✓ In cart · n », la barre arrive repliée avec le total, sans ouvrir le panier', async () => {
  const p = await ouvrir();
  const c = p.locator(carte('welcome-party'));
  await c.scrollIntoViewIfNeeded();
  await c.locator('.fs-qp').click();
  await c.locator('.fs-add').click();
  await p.waitForFunction(() => /In cart · 2/.test(document.querySelector('#programme .fs-ev[data-id="welcome-party"] .fs-add').textContent));
  assert.match(await c.locator('.fs-add').textContent(), /^✓ In cart · 2$/);
  const bar = p.locator('.fs-cb');
  await bar.waitFor({ state: 'visible' });
  assert.equal(await bar.getAttribute('data-ouvert'), 'false', 'arrive repliée');
  assert.match(await bar.locator('.fs-cb-t').textContent(), /2 TICKETS · 1 PARTY/i);
  assert.match(await bar.locator('.fs-cb-t').textContent(), /€30/);
  assert.equal(await bar.locator('.fs-cb-go').textContent(), 'Checkout');
  assert.equal(await bar.locator('.fs-cb-tg').textContent(), 'Details ▴');
  assert.equal(await bar.locator('.fs-cb-ls').isVisible(), false, 'lignes cachées tant que repliée');
  assert.equal(await p.locator('.cart-panel--open').count(), 0, 'le panier ne s’ouvre pas');
  /* ajout dans une 2e soirée (autre jour) */
  const d = p.locator(carte('brunch-day-party-june-6'));
  await d.scrollIntoViewIfNeeded();
  await d.locator('.fs-add').click();
  await p.waitForFunction(() => /3 tickets · 2 parties/i.test(document.querySelector('.fs-cb .fs-cb-t').textContent));
  assert.match(await bar.locator('.fs-cb-t').textContent(), /€45/);
  /* le panier garde bien les deux soirées */
  const panier = await p.evaluate(() => JSON.parse(localStorage.getItem('makena_cart')).map(i => [i.ticketId, i.quantity]));
  assert.deepEqual(panier, [['pt27_welcome_party', 2], ['pt27_brunch_day_party_june_6', 1]]);
  assert.deepEqual(p.errs, []);
});

test('barre : Details déplie (lignes datées), Hide details replie, animés ; Checkout ouvre le paiement du panier', async () => {
  const p = await ouvrir();
  for (const id of ['welcome-party', 'brunch-day-party-june-6']) {
    const c = p.locator(carte(id)); await c.scrollIntoViewIfNeeded(); await c.locator('.fs-add').click();
  }
  const bar = p.locator('.fs-cb');
  await p.waitForFunction(() => /2 parties/i.test(document.querySelector('.fs-cb .fs-cb-t').textContent));
  const anims = () => p.evaluate(() => document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.fs-cb')).length);
  await bar.locator('.fs-cb-tg').click();
  assert.ok(await anims() > 0, 'dépliage animé');
  assert.equal(await bar.getAttribute('data-ouvert'), 'true');
  assert.equal(await bar.locator('.fs-cb-tg').textContent(), 'Hide details ▾');
  await bar.locator('.fs-cb-ls').waitFor({ state: 'visible' });
  const lignes = await bar.locator('.fs-cb-ls li').evaluateAll(l => l.map(x => { const c = x.cloneNode(true); c.querySelectorAll('.fs-cb-ed').forEach(e => e.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); }));
  assert.deepEqual(lignes, ['SAT 5 Welcome Party × 1 €15', 'SUN 6 Brunch & Day Party × 1 €15']);
  await bar.locator('.fs-cb-tg').click();
  assert.ok(await anims() > 0, 'repliage animé');
  assert.equal(await bar.getAttribute('data-ouvert'), 'false');
  await bar.locator('.fs-cb-ls').waitFor({ state: 'hidden' });
  /* Checkout : paiement du panier (fenêtre de paiement du panier) */
  await p.evaluate(() => { window.__co = 0; const c = window.MakenaCart; const o = c.checkout; c.checkout = () => { window.__co++; }; });
  await bar.locator('.fs-cb-go').click();
  assert.equal(await p.evaluate(() => window.__co), 1);
  assert.deepEqual(p.errs, []);
});

test('barre : apparition animée, rien en mouvement réduit ; revient au rechargement si le panier a des soirées', async () => {
  const p = await ouvrir();
  const c = p.locator(carte('welcome-party')); await c.scrollIntoViewIfNeeded();
  await c.locator('.fs-add').click();
  await p.locator('.fs-cb').waitFor({ state: 'visible' });
  const n = await p.evaluate(() => document.getAnimations().filter(a => a.effect?.target?.classList?.contains('fs-cb')).length);
  assert.ok(n > 0, 'la barre glisse en place');
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.locator('.fs-cb').waitFor({ state: 'visible' });
  assert.match(await p.locator(carte('welcome-party') + ' .fs-add').textContent(), /In cart · 1/);

  const r = await ouvrir({ reducedMotion: 'reduce' });
  const c2 = r.locator(carte('welcome-party')); await c2.scrollIntoViewIfNeeded();
  await c2.locator('.fs-add').click();
  await r.locator('.fs-cb').waitFor({ state: 'visible' });
  assert.equal(await r.evaluate(() => document.getAnimations().filter(x => x.effect?.target?.closest?.('.fs-cb, .fs-dr')).length), 0, 'aucune animation en mouvement réduit');
  await r.locator('.fs-cb-tg').click();
  assert.equal(await r.evaluate(() => document.getAnimations().filter(x => x.effect?.target?.closest?.('.fs-cb, .fs-dr')).length), 0);
});

test('thème sombre : cyan d’abord (release en cours, +, boutons), barre plus claire que le fond', async () => {
  const p = await ouvrir({ colorScheme: 'dark' });
  const c = p.locator(carte('welcome-party')); await c.scrollIntoViewIfNeeded();
  await c.locator('.fs-add').click();
  await p.locator('.fs-cb').waitFor({ state: 'visible' });
  await p.waitForTimeout(500); /* fin des transitions de couleur */
  const s = await p.evaluate(() => {
    const g = (sel, k) => getComputedStyle(document.querySelector(sel))[k];
    return {
      now: g('#programme .fs-ev[data-id="welcome-party"] .fs-rl li.now', 'backgroundColor'),
      pl: g('#programme .fs-ev[data-id="welcome-party"] .fs-qp', 'backgroundColor'),
      add: g('#programme .fs-ev[data-id="brunch-day-party-june-6"] .fs-buy', 'backgroundColor'), /* bouton principal (Book now) ; Add to cart est secondaire, en contour */
      go: g('.fs-cb .fs-cb-go', 'backgroundColor'),
      bar: g('.fs-cb', 'backgroundColor'),
      body: getComputedStyle(document.body).backgroundColor,
    };
  });
  const CYAN = 'rgb(51, 195, 214)';
  assert.equal(s.now, CYAN); assert.equal(s.pl, CYAN); assert.equal(s.add, CYAN); assert.equal(s.go, CYAN);
  assert.equal(s.bar, 'rgb(21, 21, 21)'); /* thème Halo : surface #151515 (les bruns sont devenus des noirs) */
  assert.notEqual(s.bar, s.body);
});

test('375 et 1280 px : pas de débordement, barre lisible (textes ≥ 12 px)', async () => {
  for (const width of [375, 1280]) {
    const p = await ouvrir({ viewport: { width, height: 800 } });
    const c = p.locator(carte('welcome-party')); await c.scrollIntoViewIfNeeded();
    await c.locator('.fs-add').click();
    await p.locator('.fs-cb').waitFor({ state: 'visible' });
    await p.locator('.fs-cb-tg').click();
    await p.waitForTimeout(500);
    const r = await p.evaluate(() => ({
      over: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      min: Math.min(...[...document.querySelectorAll('.fs-cb *, #programme .fs-dr *')].filter(x => x.childNodes.length && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(x => parseFloat(getComputedStyle(x).fontSize))),
    }));
    assert.equal(r.over, false, 'débordement à ' + width);
    assert.ok(r.min >= 12, 'texte trop petit à ' + width + ' : ' + r.min);
  }
});

test('pages des soirées archivées : redirection 302 vers le programme, hors du plan du site', async () => {
  const rep = await page(new Request('http://x/events/portimao-2027-welcome-party'), {}, async () => null);
  assert.equal(rep.status, 302);
  assert.equal(rep.headers.get('location'), '/afronation#soiree-welcome-party', 'la soirée elle-même, pas le haut du programme');
  const plan = construire(await lireIndex(async () => null));
  assert.doesNotMatch(plan, /\/events\//);
});

test('anciennes adresses des soirées : arrivent sur la soirée dans le programme (C5)', async () => {
  const suivre = async chemin => { let r = await page(new Request('http://x' + chemin), {}, async () => null); const pas = [r.status];
    while (r.status === 301 && r.headers.get('location').startsWith('/') && !r.headers.get('location').includes('#')) { r = await page(new Request('http://x' + r.headers.get('location')), {}, async () => null); pas.push(r.status); }
    return { loc: r.headers.get('location'), pas }; };
  const a = await suivre('/events/portimao-2027-brunch-day-party-june-6');
  assert.equal(a.loc, '/afronation#soiree-brunch-day-party-june-6');
  const dc = await suivre('/dc-welcome-party');
  assert.equal(dc.loc, '/afro-plus-dc#programme', 'soirée d\'une édition passée, absente du programme : le haut du programme');
});

test('pages des soirées : MK_SOIREES_OUVERTES=1 les rouvre sans changer le code', async () => {
  const avant = process.env.MK_SOIREES_OUVERTES;
  process.env.MK_SOIREES_OUVERTES = '1';
  try { assert.equal((await page(new Request('http://x/events/portimao-2027-welcome-party'), {}, async () => null)).status, 200); }
  finally { if (avant === undefined) delete process.env.MK_SOIREES_OUVERTES; else process.env.MK_SOIREES_OUVERTES = avant; }
});

test('panier ouvert : la barre ne couvre pas son bouton de paiement', async () => {
  const p = await ouvrir({ viewport: { width: 375, height: 812 } });
  await p.locator(`${carte('welcome-party')} .fs-add`).click();
  await p.locator('.fs-cb').waitFor();
  await p.evaluate(() => window.MK.chargerPanier().then(c => c.open()));
  await p.locator('.cart-panel--open').waitFor(); await p.waitForTimeout(700);
  const dessus = await p.evaluate(() => { const g = document.querySelector('#makena-cart-checkout').getBoundingClientRect(); return !!document.elementFromPoint(g.x + 20, g.y + g.height / 2).closest('.fs-cb'); });
  assert.equal(dessus, false);
  await p.context().close();
});

test('375 px : noms des releases jamais coupés (« Community » entier)', async () => {
  const p = await ouvrir({ viewport: { width: 375, height: 812 } });
  const coupes = await p.evaluate(() => [...document.querySelectorAll('#programme .fs-rl li:not([hidden]) span')].filter(s => s.scrollWidth > s.clientWidth + 0.5).map(s => s.textContent));
  assert.deepEqual([...new Set(coupes)], []);
  await p.context().close();
});
