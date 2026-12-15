// Page Ambassador : bande de photos qui glisse, formules côte à côte, étapes en chemin, candidature écrite comme un e-mail.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const ouvrir = async (w, o = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, ...o }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/ambassador');
  return { ctx, p };
};
const debord = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('photos : une bande qui glisse toute seule, autre style que les cartes des autres pages', async () => {
  const { ctx, p } = await ouvrir(375);
  assert.equal(await p.locator('.fo-ph').count(), 0, 'plus de cartes inclinées ici');
  assert.ok(await p.locator('.fo-mur--bande img').count() >= 6);
  assert.notEqual(await p.$eval('.fo-bande-p', x => getComputedStyle(x).animationName), 'none');
  const x0 = await p.$eval('.fo-bande-p', x => x.getBoundingClientRect().left);
  await p.waitForFunction(a => Math.abs(document.querySelector('.fo-bande-p').getBoundingClientRect().left - a) > 2, x0, { timeout: 8000 });
  assert.equal(await debord(p), 0);
  await ctx.close();
});

test('photos, mouvement réduit : bande fixe que l’on fait défiler au doigt', async () => {
  const { ctx, p } = await ouvrir(375, { reducedMotion: 'reduce' });
  assert.equal(await p.$eval('.fo-bande-p', x => getComputedStyle(x).animationName), 'none');
  assert.equal(await p.$eval('.fo-mur--bande', x => getComputedStyle(x).overflowX), 'auto');
  await ctx.close();
});

for (const w of [375, 1280]) test(`formules alignées horizontalement à ${w} px`, async () => {
  const { ctx, p } = await ouvrir(w);
  const r = await p.$$eval('.fo-n', l => l.map(x => { const c = x.getBoundingClientRect(); return { t: Math.round(c.top), l: Math.round(c.left), w: c.width }; }));
  assert.equal(r.length, 2);
  assert.equal(r[0].t, r[1].t, 'même ligne');
  assert.ok(r[1].l > r[0].l);
  assert.ok(r.every(x => x.w >= 240), `largeur lisible : ${r.map(x => x.w)}`);
  if (w === 375) assert.ok(await p.$eval('.fo-nv', x => x.scrollWidth > x.clientWidth && getComputedStyle(x).scrollSnapType.startsWith('x')), 'se fait glisser');
  assert.equal(await debord(p), 0);
  await ctx.close();
});

for (const w of [375, 1280]) test(`How it works en chemin à ${w} px : étapes en quinconce reliées par un pointillé`, async () => {
  const { ctx, p } = await ouvrir(w);
  const r = await p.$$eval('.fo-ch > li', l => l.map(x => { const c = x.getBoundingClientRect(); return { t: c.top, l: Math.round(c.left), svg: !!x.querySelector('.fo-ch-i svg'), trait: getComputedStyle(x, '::after').borderTopStyle }; }));
  assert.equal(r.length, 3);
  assert.ok(r[0].t < r[1].t && r[1].t < r[2].t);
  assert.ok(r[1].l > r[0].l + 20, 'la 2e à droite');
  assert.equal(r[2].l, r[0].l, 'la 3e revient à gauche');
  assert.ok(r.every(x => x.svg), 'une icône par étape');
  assert.equal(r[0].trait, 'dashed'); assert.equal(r[1].trait, 'dashed');
  assert.equal(await debord(p), 0);
  await ctx.close();
});

for (const [w, theme] of [[375, 'light'], [375, 'dark'], [1280, 'light']]) test(`candidature « le message » à ${w} px (${theme})`, async () => {
  const { ctx, p } = await ouvrir(w, { colorScheme: theme });
  const t = await p.textContent('.fo-ml');
  for (const m of ['New message', 'Makena crew', 'Make me an ambassador', 'Instagram/TikTok']) assert.ok(t.includes(m), m);
  for (const id of ['firstName', 'lastName', 'city', 'instagram', 'why']) assert.equal(await p.locator(`.fo-ml-c #${id}`).count(), 1, id);
  assert.equal(await p.locator('.fo-ml #email').count(), 1);
  assert.equal(await p.locator('.fo-ml button[type="submit"]').count(), 1);
  const h = await p.$$eval('.fo-ml input, .fo-ml select, .fo-ml textarea, .fo-ml button', l => l.map(x => [x.id || x.type, x.getBoundingClientRect().height, parseFloat(getComputedStyle(x).fontSize)]));
  for (const [id, haut, police] of h) { assert.ok(haut >= 44, `${id} : ${haut}px`); if (id !== 'submit') assert.ok(police >= 16, `${id} : police ${police}`); }
  assert.ok(await p.$$eval('.fo-ml input, .fo-ml select, .fo-ml textarea', l => l.every(x => x.labels.length || x.getAttribute('aria-label'))), 'chaque champ a un nom');
  assert.equal(await debord(p), 0);
  await ctx.close();
});

test('candidature : lignes à compléter au lieu des cases, lignes resserrées, seule la zone « a few words » reste une case', async () => {
  const { ctx, p } = await ouvrir(375);
  const r = await p.evaluate(() => {
    const s = id => { const c = getComputedStyle(document.getElementById(id)); return { haut: parseFloat(c.borderTopWidth), bas: parseFloat(c.borderBottomWidth), cote: parseFloat(c.borderLeftWidth) + parseFloat(c.borderRightWidth), fond: c.backgroundColor, rayon: parseFloat(c.borderTopLeftRadius) }; };
    const y = id => document.getElementById(id).getBoundingClientRect().bottom, aide = getComputedStyle(document.getElementById('why-hint'));
    return { lignes: ['firstName', 'lastName', 'city', 'instagram', 'howHeard'].map(s), why: s('why'), pas: [y('lastName') - y('firstName'), y('instagram') - y('city')].filter(d => d > 4), aide: parseFloat(aide.fontSize), aideLh: parseFloat(aide.lineHeight) };
  });
  for (const l of r.lignes) { assert.equal(l.haut, 0); assert.equal(l.cote, 0); assert.ok(l.bas >= 1); assert.equal(l.fond, 'rgba(0, 0, 0, 0)'); assert.equal(l.rayon, 0); }
  assert.ok(r.why.haut >= 1 && r.why.cote >= 2 && r.why.rayon >= 8, 'la zone de texte reste une case');
  for (const d of r.pas) assert.ok(d <= 38, `lignes espacées de ${d}px`);
  assert.ok(r.aide >= 12 && r.aide <= 13, `aide en ${r.aide}px`);
  await ctx.close();
});
