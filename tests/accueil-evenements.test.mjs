import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, enVente } from './aide.mjs';

/* Les photos du fondu se choisissent dans l'admin ; le dépôt peut n'en garder aucune : les tests du fondu en posent deux. */
const ACCUEIL = JSON.parse(readFileSync(new URL('../donnees/pages/accueil.json', import.meta.url), 'utf8'));
const avecFondu = async k => (k === 'site:page:en:accueil'
  ? JSON.stringify({ ...ACCUEIL, hero: { ...ACCUEIL.hero, photos: [{ photo: 'images/accueil/fete.webp' }, { photo: 'images/accueil/boat.webp' }] } }) : enVente(k));

let srv, srvF, b;
before(async () => { srv = await serveur(); srvF = await serveur(avecFondu); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); srvF.close(); });
const page = async (o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };
const ouvrir = (p, h = '/') => p.goto(srv.url + h, { waitUntil: 'domcontentloaded' });

/* Les voyages de groupe ont quitté l'accueil (doublon « Group trips » retiré) : le tableau des événements reste, Portimão dedans. */
test('événements : le tableau des événements, Portimão dedans, ventes ouvertes en tête', async () => {
  const p = await page();
  await ouvrir(p);
  const r = await p.evaluate(() => {
    const ev = document.getElementById('events');
    const rows = [...ev.querySelectorAll('.rowb')];
    return {
      evCls: ev.className, trips: document.querySelectorAll('#trips, .pass').length,
      ids: rows.map(r => r.id), villes: rows.map(r => r.querySelector('.ev-ct').textContent),
      port: (() => { const r = document.getElementById('ev-portimao'); const a = r.querySelector('a.bk2'); return [r.querySelector('.ev-dt').textContent, r.querySelector('.ev-sb').textContent.trim(), a.getAttribute('href'), a.querySelector('.go').textContent.trim()]; })(),
      nbPort: ev.textContent.split('Portimão').length - 1 + ev.textContent.split('PORTIMÃO').length - 1,
    };
  });
  assert.match(r.evCls, /\bcmg\b/); assert.equal(r.trips, 0, 'plus de cartes voyages sur l’accueil');
  /* serveur de test : Portimão, Paris et D.C. (annoncés dans le dépôt) sont servis en vente, donc en tête */
  assert.deepEqual(r.ids, ['ev-portimao', 'ev-paris', 'ev-dc', 'ev-berlin', 'ev-albania', 'ev-london'], 'en vente en tête');
  assert.deepEqual(r.villes, ['Portimão', 'Paris', 'Washington D.C.', 'Berlin', 'Albania', 'London']);
  assert.deepEqual(r.port, ['Jun 5–13', 'Festival week', '/portimao', 'See the events →']);
  assert.equal(r.nbPort, 1, 'Portimão une seule fois');
});

/* « Group trips » et le bloc « Get your spot » (compte à rebours 2) ont quitté l'accueil : un seul bouton, vers les événements. */
test('haut de page : événements d\'abord, rien vers Afriskii', async () => {
  const p = await page();
  await p.addInitScript(() => { window.__acNow = new Date('2026-12-09T23:00:00Z').getTime(); });
  await ouvrir(p); await p.waitForTimeout(300);
  const r = await p.evaluate(() => {
    const h = document.querySelector('.hero'), bt = [...h.querySelectorAll('.bt a')].map(a => [a.className, a.getAttribute('href'), a.textContent.trim()]);
    const nx = h.querySelector('.nx');
    return { bt, afr: h.querySelectorAll('a[href="/afriskii"]').length, nx: [nx.getAttribute('href'), nx.textContent.replace(/\s+/g, ' ')], jours: document.querySelector('#ac-cd [data-u="d"]').textContent };
  });
  assert.deepEqual(r.bt, [['btn r', '#events', 'See upcoming events →']]);
  assert.equal(r.afr, 0);
  assert.equal(r.nx[0], '#ev-portimao'); assert.match(r.nx[1], /Portimão/); assert.match(r.nx[1], /Jun 5–13/);
  assert.equal(r.jours, '177');
});

const ouvert = (p, id) => p.evaluate(id => { const r = document.getElementById(id), b = r.querySelector('.bk2'), q = r.getBoundingClientRect();
  return { vue: q.top < innerHeight && q.bottom > 0, focus: document.activeElement === b, cache: r.hidden }; }, id);

test('villes : l\'adresse /#ev-paris amène à la carte de Paris et y pose le focus ; sans JavaScript elle y mène', async () => {
  const p = await page();
  await ouvrir(p, '/#ev-paris');
  const dansVue = () => { const q = document.getElementById('ev-paris').getBoundingClientRect(); return q.top < innerHeight && q.bottom > 0; };
  assert.ok(await p.waitForFunction(dansVue, null, { timeout: 3000 }).then(() => true, () => false), 'Paris dans la vue');
  /* la carte est dans la vue un instant avant de recevoir le focus : machine chargée, on l'attend */
  await p.waitForFunction(() => document.getElementById('ev-paris').contains(document.activeElement), null, { timeout: 3000 }).catch(() => {});
  assert.deepEqual(await ouvert(p, 'ev-paris'), { vue: true, focus: true, cache: false });
  const q = await page({ javaScriptEnabled: false });
  await q.goto(srv.url + '/#ev-paris', { waitUntil: 'load' }); /* sans JS, le navigateur saute à l'ancre une fois la page chargée */
  let vu = false; /* waitForFunction ne tourne pas sans JS : on interroge à intervalles */
  for (let i = 0; i < 30 && !vu; i++) { vu = await q.evaluate(dansVue); if (!vu) await q.waitForTimeout(100); }
  assert.ok(vu, 'Paris dans la vue sans JS');
});

const actif = p => p.evaluate(() => [...document.querySelectorAll('#hb .hs')].findIndex(h => h.classList.contains('on')));

test('fondu : 3 photos d\'événements, les 2 dernières posées après le chargement, elles alternent', async () => {
  const p = await page();
  await p.addInitScript(() => { window.__acFade = 300; window.__avant = null; document.addEventListener('DOMContentLoaded', () => { window.__avant = [...document.querySelectorAll('#hb .hs')].map(h => h.style.getPropertyValue('--img')); }); });
  await p.goto(srvF.url + '/', { waitUntil: 'load' });
  const r = await p.evaluate(() => ({ n: document.querySelectorAll('#hb .hs').length, p: [...document.querySelectorAll('#hb .hs')].map(h => h.dataset.p || 'hero'), avant: window.__avant, apres: [...document.querySelectorAll('#hb .hs')].map(h => h.style.getPropertyValue('--img')) }));
  assert.equal(r.n, 3);
  assert.deepEqual(r.p, ['hero', 'fete', 'boat']);
  assert.deepEqual(r.avant, ['', '', ''], 'rien posé avant le chargement');
  assert.deepEqual(r.apres, ['', 'var(--p-fete)', 'var(--p-boat)']);
  const vus = await p.evaluate(() => new Promise(ok => { const v = new Set(); const t = setInterval(() => v.add([...document.querySelectorAll('#hb .hs')].findIndex(h => h.classList.contains('on'))), 50); setTimeout(() => { clearInterval(t); ok([...v].sort()); }, 1200); }));
  assert.deepEqual(vus, [0, 1, 2], 'les 3 photos passent');
  assert.deepEqual(p.errs, []);
});

test('fondu : immobile avec reduced-motion et hors de l\'écran', async () => {
  const p = await page({ reducedMotion: 'reduce' });
  await p.addInitScript(() => { window.__acFade = 300; });
  await p.goto(srvF.url + '/', { waitUntil: 'load' }); await p.waitForTimeout(1000);
  assert.equal(await actif(p), 0);
  const q = await page();
  await q.addInitScript(() => { window.__acFade = 300; });
  await q.goto(srvF.url + '/', { waitUntil: 'load' });
  await q.evaluate(() => scrollTo(0, document.body.scrollHeight / 2)); await q.waitForTimeout(400);
  const a = await actif(q); await q.waitForTimeout(1000);
  assert.equal(await actif(q), a, 'en pause hors écran');
});

const barre = p => p.evaluate(() => { const s = document.querySelector('.mk-sb'), a = s.querySelector('a'); return [s.querySelector('.mk-sb-l').textContent.replace(/\s+/g, ' ').trim(), a.getAttribute('href'), a.textContent.trim()]; });

test('barre du bas : « See events » par défaut ; l\'événement visé par l\'adresse sinon', async () => {
  const p = await page();
  await ouvrir(p); await p.waitForTimeout(300);
  const [t0, h0, b0] = await barre(p);
  assert.match(t0, /Upcoming events/); assert.equal(h0, '#events'); assert.equal(b0, 'See events');
  /* un clic sur une carte ouvre désormais sa page : la barre reprend l'événement quand on arrive par son adresse /#ev-ville */
  const q = await page();
  await ouvrir(q, '/#ev-paris'); await q.waitForTimeout(600);
  const [t1, h1, b1] = await barre(q);
  assert.match(t1, /Jun 18–22/); assert.match(t1, /Paris · Fête de la Musique/); assert.equal(h1, '/paris'); assert.equal(b1, 'See the week');
  assert.equal(await p.locator('.mk-sb [data-ac-reserve]').count(), 0);
});

test('premier écran : boutons visibles sans défiler', async () => {
  for (const [width, height] of [[390, 844], [1280, 800], [1440, 900], [1920, 1080]]) {
    const p = await page({ viewport: { width, height }, hasTouch: false });
    await p.goto(srv.url + '/', { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
    /* mise en page finale (polices et requêtes de conteneur appliquées) : lente quand la suite tourne en parallèle */
    await p.waitForFunction(() => document.querySelector('.hero .bt').getBoundingClientRect().bottom <= innerHeight, null, { timeout: 4000 }).catch(() => {});
    const r = await p.evaluate(() => ({ bas: document.querySelector('.hero .bt').getBoundingClientRect().bottom, h: innerHeight, h1: document.querySelector('.hero h1').getBoundingClientRect().height }));
    assert.ok(r.bas <= r.h, `${width}×${height} : boutons à ${Math.round(r.bas)} px pour ${r.h}`);
    assert.ok(r.h1 > height * .09, 'le titre reste visible : ' + Math.round(r.h1)); /* taille réduite trois fois à la demande du propriétaire (hero K2) */
  }
});

const mesures = p => p.evaluate(() => { const nx = document.querySelector('.hero .nx'), r = nx.getBoundingClientRect();
  return { nxH: r.height, nxW: r.width, cdFs: Math.max(...[...nx.querySelectorAll('.cd b')].map(b => parseFloat(getComputedStyle(b).fontSize))), sec: nx.querySelectorAll('[data-u="s"]').length,
    point: getComputedStyle(nx.querySelector('.nth'), '::after').content, ln: Math.max(...[...document.querySelectorAll('.hero .ln')].map(l => parseFloat(getComputedStyle(l).fontSize))),
    bt: [...document.querySelectorAll('.hero .bt a')].map(a => { const q = a.getBoundingClientRect(); return [Math.round(q.top), Math.round(q.height)]; }), ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });

test('haut de page : carte « Next » compacte avec tuiles et secondes, titre réduit, bouton sur une ligne de texte', async () => {
  for (const [w, h, lnMax, lnMin] of [[320, 640, 34, 26], [390, 844, 34, 28], [1280, 800, 54, 40], [1440, 900, 54, 40]]) {
    const p = await page({ viewport: { width: w, height: h }, hasTouch: w < 768 });
    await p.goto(srv.url + '/', { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
    const m = await mesures(p);
    assert.ok(m.nxH <= 96, `${w} : carte Next ${m.nxH} px de haut`);
    assert.ok(m.cdFs >= 16 && m.cdFs <= 22, `${w} : chiffres ${m.cdFs} px`);
    assert.equal(m.sec, 1, 'les secondes défilent (demande du propriétaire)');
    assert.ok(m.point === 'none' || m.point === 'normal', 'pas de point rose clignotant');
    assert.ok(m.ln <= lnMax && m.ln >= lnMin, `${w} : titre ${m.ln} px`);
    assert.ok(m.bt.length >= 1 && m.bt.every(([t]) => t === m.bt[0][0]), `${w} : boutons sur la même ligne`);
    assert.ok(m.bt.every(([, hh]) => hh >= 44 && hh <= 56), `${w} : boutons sur une seule ligne de texte`);
    assert.equal(m.ov, 0);
  }
});

/* depuis le hero K2, la carte « Next » est posée sous le bouton : centrée sur téléphone, alignée à gauche sur ordinateur */
test('carte Portimão : mise en avant (fond clair, halo orange, étiquette Next, flèche), centrée sur téléphone', async () => {
  for (const [w, h, centre] of [[320, 640, true], [390, 844, true], [1280, 800, false]]) {
    const p = await page({ viewport: { width: w, height: h }, hasTouch: w < 768 });
    await p.goto(srv.url + '/', { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
    const r = await p.evaluate(() => { const nx = document.querySelector('.hero .nx'), q = nx.getBoundingClientRect(), s = getComputedStyle(nx);
      return { g: q.left, d: document.documentElement.clientWidth - q.right, h: q.height, bg: s.backgroundColor, sh: s.boxShadow, tag: (nx.querySelector('.tag') || {}).textContent, fl: !!nx.querySelector('.ar'), ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
    const [R, G, B] = r.bg.match(/[\d.]+/g).map(Number);
    assert.ok(R > 200 && G > 200 && B > 190, `${w} : fond clair (${r.bg})`);
    assert.match(r.sh, /rgba\(255, 138, 31/, `${w} : halo orange`);
    assert.equal(r.tag, 'Next'); assert.ok(r.fl, 'flèche');
    assert.ok(r.h >= 44 && r.h <= 96, `${w} : hauteur ${r.h}`);
    if (centre) assert.ok(Math.abs(r.g - r.d) <= 2, `${w} : centrée (${r.g} / ${r.d})`);
    else assert.ok(r.g < r.d, `${w} : alignée à gauche sur ordinateur`);
    assert.equal(r.ov, 0);
  }
});

test('Coming up : vente programmée comptée (en tête) sans étiquette ; seule la vente ouverte dit « On sale »', async () => {
  const { rendre } = await import('../netlify/functions/lib/site/modeles/accueil.mjs');
  const { DEFAUTS } = await import('../netlify/functions/lib/site/defauts.gen.mjs');
  const { completer } = await import('../netlify/functions/lib/site/champs.mjs');
  const { MODELES } = await import('../netlify/functions/lib/site/modeles/index.mjs');
  const d = completer(MODELES.accueil.schema, structuredClone(DEFAUTS.accueil));
  const ev = d.evenements.find(v => v.id === 'berlin');
  ev.billets = 'programmee'; ev.ouverture = '2099-03-01';
  const h = rendre(d, { base: 'https://makenaevents.com', marque: { nom: 'Makena' } }).corps;
  assert.match(h, /id="ev-berlin"[^>]*data-vente="prog"/);
  assert.ok(!/id="ev-berlin"[^>]*>(?:(?!id="ev-)[\s\S])*ev-ch/.test(h), 'Berlin : pas d’étiquette');
  assert.equal((h.match(/class="ev-ch"/g) || []).length, (h.match(/data-vente="ok"/g) || []).length, 'étiquette = vente ouverte');
  assert.ok(!/id="ev-london"[^>]*data-vente/.test(h), 'London : pas de vente');
});
