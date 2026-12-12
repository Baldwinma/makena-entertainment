// Retouches de l'accueil demandées après la mise en ligne : pas de pastilles de villes, tailles plus sobres,
// talon des cartes voyage plus discret, chiffres clés lancés ensemble.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (w = 1280, h = 800, o = {}) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + '/', { waitUntil: 'domcontentloaded' }); return p; };

test('haut de page : plus de pastilles de villes sous les boutons', async () => {
  const p = await page();
  assert.equal(await p.$$eval('.hero .cities', l => l.length), 0);
  assert.equal(await p.$$eval('.hero .hm nav', l => l.length), 0);
});

test('tailles sobres : titres de section, boutons et talon des cartes voyage', async () => {
  for (const [w, h] of [[375, 812], [1280, 800]]) {
    const p = await page(w, h);
    const m = await p.evaluate(() => {
      const px = (s, k = 'fontSize') => parseFloat(getComputedStyle(document.querySelector(s))[k]);
      return { h2: px('#events .h2'), btn: px('.hero .btn'), btnH: document.querySelector('.hero .btn').getBoundingClientRect().height, talon: px('.ps b'), fleche: document.querySelector('.ps .ar').getBoundingClientRect().width, corps: px('body') };
    });
    assert.ok(m.h2 <= (w < 768 ? 30 : 46), `${w} : titre de section ${m.h2}px`);
    assert.ok(m.btn <= 15, `${w} : texte des boutons ${m.btn}px`);
    assert.ok(m.btnH >= 44 && m.btnH <= 48, `${w} : boutons ${m.btnH}px de haut`);
    assert.ok(m.talon <= 18, `${w} : talon « Book now » ${m.talon}px`);
    assert.ok(m.fleche >= 44 && m.fleche <= 46, `${w} : flèche du talon ${m.fleche}px`);
    assert.ok(m.corps <= 16);
  }
});

test('chiffres clés : les quatre cartes partent ensemble, l\'avion repart du début avec elles', async () => {
  const p = await page(375, 812);
  await p.waitForTimeout(2500); /* l'avion aurait déjà volé si son animation partait du chargement */
  /* mesure faite dans la page, à l'instant où chaque compteur commence (sous charge, une lecture après coup arrive trop tard) */
  const r = await p.evaluate(() => new Promise(fin => {
    const nums = [...document.querySelectorAll('#rg .num')], av = () => document.querySelector('#rg .c4 animateMotion'); /* relu à chaque fois : le lancement redessine le SVG */
    const t = nums.map(() => null); let avion = null;
    const vol = () => { const a = av(); try { return a.ownerSVGElement.getCurrentTime() - a.getStartTime(); } catch { return null; } };
    /* décalage entre le départ de l'avion et celui du premier compteur (l'avion n'a d'intervalle qu'au tick SVG suivant) */
    const lire = () => { const v = vol(); if (v === null) return setTimeout(lire, 20); avion = v - (performance.now() - Math.min(...t)) / 1000; fini(); };
    const fini = () => { fin({ ecart: Math.max(...t) - Math.min(...t), avion, depart: av().getAttribute('begin'), partis: t.map(x => x !== null) }); };
    const o = new MutationObserver(() => {
      const now = performance.now();
      nums.forEach((n, i) => { if (t[i] === null && n.textContent !== n.dataset.n + n.dataset.s) t[i] = now; });
      if (t.every(x => x !== null)) { o.disconnect(); lire(); }
    });
    o.observe(document.getElementById('rg'), { subtree: true, childList: true, characterData: true });
    setTimeout(() => { o.disconnect(); fin({ ecart: t.every(x => x !== null) ? Math.max(...t) - Math.min(...t) : Infinity, avion, depart: av().getAttribute('begin'), partis: t.map(x => x !== null) }); }, 8000);
    const g = document.getElementById('rg').getBoundingClientRect(); scrollTo({ top: scrollY + g.top - innerHeight * .55, behavior: 'instant' });
  }));
  assert.equal(r.depart, 'indefinite', 'l\'avion est lancé par le script, pas par l\'horloge du navigateur (Safari)');
  assert.deepEqual(r.partis, [true, true, true, true], 'les quatre compteurs démarrent');
  assert.ok(r.ecart < 100, `compteurs lancés ensemble (écart ${r.ecart} ms)`);
  assert.ok(r.avion !== null && Math.abs(r.avion) < 1, r.avion === null ? 'l\'avion n\'a pas décollé avec les compteurs' : `avion décalé de ${r.avion} s par rapport aux compteurs`);
  assert.deepEqual(p.errs, []);
});

test('chiffres clés : « calculer automatiquement » compte les pages publiées', async () => {
  const { chargerPage } = await import('../netlify/functions/lib/site/contenu.mjs');
  const { DEFAUTS, INDEX } = await import('../netlify/functions/lib/site/defauts.gen.mjs');
  const r = structuredClone(DEFAUTS.accueil.records);
  r.evenements.auto = true; r.destinations.auto = true; r.voyages.auto = true; r.voyages.lieux = [];
  const lire = async k => (k === 'site:page:en:accueil' ? JSON.stringify({ ...DEFAUTS.accueil, records: r }) : null);
  const { contenu } = await chargerPage({ chemin: '/', lireReglage: lire });
  const pub = m => INDEX.filter(p => p.modele === m && p.statut === 'publie').length;
  assert.equal(contenu.records.evenements.nombre, pub('evenement'));
  assert.deepEqual(contenu.records.destinations.lieux.map(l => l.texte), ['Berlin', 'Portimão', 'Paris', 'Albania', 'London', 'D.C.']);
  assert.equal(contenu.records.destinations.nombre, 6);
  assert.equal(contenu.records.voyages.nombre, pub('voyage'));
  assert.deepEqual(contenu.records.voyages.lieux.map(l => l.texte), ['United States', 'Jamaica', 'Dominican Republic'], 'liste vide : remplie depuis les pages voyage');
  /* sans la case, les chiffres saisis restent */
  const { contenu: c2 } = await chargerPage({ chemin: '/', lireReglage: async () => null });
  assert.equal(c2.records.evenements.nombre, DEFAUTS.accueil.records.evenements.nombre);
  const { MODELES } = await import('../netlify/functions/lib/site/modeles/index.mjs');
  const champs = MODELES.accueil.schema.find(c => c.cle === 'records').champs;
  for (const k of ['evenements', 'destinations', 'voyages']) assert.ok(champs.find(c => c.cle === k).champs.some(c => c.cle === 'auto' && c.type === 'booleen'), k);
});

test('Past events : plus de photos dans la frise ; galerie « Content from past events » juste après, gérée dans l\'admin', async () => {
  const { MODELES } = await import('../netlify/functions/lib/site/modeles/index.mjs');
  const s = MODELES.accueil.schema;
  assert.ok(!s.find(c => c.cle === 'passes').champs.some(c => c.cle === 'photos'), 'plus de photos par édition');
  const g = s.find(c => c.cle === 'galerie');
  assert.equal(g.type, 'liste'); assert.ok(g.champs.some(c => c.cle === 'photo' && c.type === 'image'));
  const p = await page(1280, 800);
  const r = await p.evaluate(() => ({ ph: document.querySelectorAll('#pst .ph, #pst .gp').length, suivant: document.querySelector('#pst + section')?.id,
    h2: document.querySelector('#galerie h2')?.textContent.trim(), n: document.querySelectorAll('#galerie .cf-c').length, imgs: [...document.querySelectorAll('#galerie .cf-c img')].every(i => i.alt && (i.getAttribute('src') || i.dataset.src)) }));
  assert.equal(r.ph, 0); assert.equal(r.suivant, 'galerie'); assert.equal(r.h2, 'Content from past events.');
  assert.ok(r.n >= 5, `${r.n} photos`); assert.ok(r.imgs, 'chaque photo a sa description');
});

test('galerie : coverflow 3D sans flèches — défile seule, clic, clavier, glisser au doigt ou à la souris', async () => {
  for (const [w, h] of [[375, 812], [1280, 800]]) {
    const p = await page(w, h, { hasTouch: w < 768 });
    await p.locator('#galerie').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    const actif = () => p.evaluate(() => [...document.querySelectorAll('#galerie .cf-c')].findIndex(c => c.getAttribute('aria-current') === 'true'));
    assert.equal(await p.$$eval('#galerie .cf-nav, #galerie .cf-p, #galerie .cf-n', l => l.length), 0, 'plus de flèches');
    const t = await p.evaluate(() => { const c = document.querySelectorAll('#galerie .cf-c'); return [getComputedStyle(c[0]).transform, getComputedStyle(c[1]).transform]; });
    assert.notEqual(t[0], t[1], 'les voisines sont inclinées');
    const a0 = await actif(); await p.waitForTimeout(4200);
    assert.notEqual(await actif(), a0, 'défilement automatique');
    const n = await p.$$eval('#galerie .cf-c', l => l.length);
    const b = await p.$eval('#galerie .cf', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const a1 = await actif();
    await p.mouse.move(b.x + 80, b.y); await p.mouse.down(); await p.mouse.move(b.x - 40, b.y, { steps: 5 }); await p.mouse.move(b.x - 80, b.y, { steps: 5 }); await p.mouse.up();
    await p.waitForTimeout(300); assert.equal(await actif(), (a1 + 1) % n, 'glisser à la souris vers la gauche : photo suivante');
    await p.focus('#galerie .cf'); const a2 = await actif(); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(300); assert.equal(await actif(), (a2 - 1 + n) % n, 'clavier');
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert.equal(ov, 0);
    assert.deepEqual(p.errs, []);
  }
});

test('galerie : immobile en mouvement réduit', async () => {
  const p = await page(1280, 800, { reducedMotion: 'reduce' });
  await p.locator('#galerie').scrollIntoViewIfNeeded(); await p.waitForTimeout(4200);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('#galerie .cf-c')].findIndex(c => c.getAttribute('aria-current') === 'true')), 0);
});

test('Past events : la première édition se dévoile au défilement, pas d\'emblée', async () => {
  const p = await page(1280, 800);
  await p.waitForTimeout(400);
  const avant = await p.evaluate(() => { const s = document.querySelector('#pl .pg2'); return { n: s.querySelector('.cnt b').textContent, v: getComputedStyle(s.querySelector('.dy')).getPropertyValue('--v').trim() }; });
  assert.equal(avant.n, '0'); assert.ok(!avant.v || +avant.v === 0, 'barres encore vides : ' + avant.v);
  await p.evaluate(() => { const r = document.getElementById('pb').getBoundingClientRect(); scrollTo({ top: scrollY + r.top - 80, behavior: 'instant' }); });
  await p.waitForTimeout(400);
  const apres = await p.evaluate(() => { const s = document.querySelector('#pl .pg2'), b = s.querySelector('.cnt b'); return { n: +b.textContent, v: +b.dataset.v }; });
  assert.equal(apres.n, apres.v, 'compteur plein une fois la frise en vue');
});

const bordure = (p, sel) => p.$$eval(sel, l => l.map(el => { const b = el.querySelector(':scope > .bd'); if (!b) return null; const s = getComputedStyle(b, '::before'), g = getComputedStyle(b, '::after'); return { cls: b.className, aria: b.getAttribute('aria-hidden'), anim: s.animationName, glow: g.filter, mask: (s.maskComposite || s.webkitMaskComposite || '') , ptr: getComputedStyle(b).pointerEvents }; }));

test('compte à rebours : entouré d’un arc néon qui tourne, couleur de la charte', async () => {
  for (const [w, h] of [[375, 812], [1280, 800]]) {
    const p = await page(w, h);
    const [n] = await bordure(p, '.hero .nx');
    assert.ok(n, `${w} : bordure néon présente`);
    assert.match(n.cls, /\bneon\b/); assert.equal(n.aria, 'true'); assert.equal(n.ptr, 'none');
    assert.equal(n.anim, 'bd-tour'); assert.match(n.glow, /blur/);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w} : pas de débordement`);
    assert.deepEqual(p.errs, []);
  }
  const p = await page(375, 812, { reducedMotion: 'reduce' });
  assert.equal((await bordure(p, '.hero .nx'))[0].anim, 'none');
});

test('events phares et « Get your spot » : bordure pulsante aux couleurs de la charte', async () => {
  for (const [w, h] of [[375, 812], [1280, 800]]) {
    const p = await page(w, h);
    const ft = await bordure(p, '.rowb.ft');
    assert.ok(ft.length >= 1, 'au moins un event phare');
    for (const f of ft) { assert.ok(f, 'chaque phare a sa bordure'); assert.match(f.cls, /\bpulse\b/); assert.equal(f.anim, 'bd-tour'); assert.match(f.glow, /blur/); }
    assert.equal(await p.$$eval('.rowb:not(.ft) > .bd', l => l.length), 0, 'seuls les phares ont la bordure');
    const [k] = await bordure(p, '.abx .kick');
    assert.ok(k, 'Get your spot a sa bordure'); assert.match(k.cls, /\bpulse\b/);
    const r = await p.$eval('.rowb.ft', el => { const bd = el.querySelector('.bd'), b = getComputedStyle(bd, '::before'), cs = getComputedStyle(el);
      return { bw: parseFloat(b.paddingTop), anim: cs.animationName, ombre: cs.boxShadow, couleurs: new Set(b.backgroundImage.match(/rgba?\([^)]*\)/g) || []).size }; });
    assert.ok(r.bw <= 2, `contour fin (${r.bw}px)`);
    assert.match(r.anim, /mk-halo/, 'halo animé');
    assert.notEqual(r.ombre, 'none', 'halo visible');
    assert.ok(r.couleurs >= 2 && r.couleurs <= 3, `3 couleurs max (${r.couleurs})`);
    assert.deepEqual(p.errs, []);
  }
  const p = await page(375, 812, { reducedMotion: 'reduce' });
  assert.ok((await bordure(p, '.rowb.ft')).every(f => f.anim === 'none'));
  assert.equal(await p.$eval('.rowb.ft', el => getComputedStyle(el).animationName), 'none', 'halo fixe en mouvement réduit');
});

test('galerie : attend pendant le survol à la souris, repart ensuite', async () => {
  const p = await page(1280, 800);
  await p.locator('#galerie').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  const actif = () => p.evaluate(() => [...document.querySelectorAll('#galerie .cf-c')].findIndex(c => c.getAttribute('aria-current') === 'true'));
  const b = await p.$eval('#galerie .cf', e => { const r = e.getBoundingClientRect(); return { x: r.left + 20, y: r.top + 20 }; });
  await p.mouse.move(b.x, b.y); const a0 = await actif(); await p.waitForTimeout(4000);
  assert.equal(await actif(), a0, 'immobile au survol');
  await p.mouse.move(5, 5); await p.waitForTimeout(5200);
  assert.notEqual(await actif(), a0, 'repart après le survol');
});
