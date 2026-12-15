// Menu « carte » : à l'ouverture, la page devient une carte arrondie qui rétrécit et glisse à gauche ;
// le menu occupe un panneau à droite (jamais tout l'écran). Un toucher sur la carte ou Échap le ferme.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (o = {}) => { const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p; };
const CHEMIN = '/afro-plus-dc';
const etat = p => p.evaluate(() => {
  const pg = document.querySelector('.mk-page'), m = document.getElementById('mk-menu'), r = pg.getBoundingClientRect(), nav = m.querySelector('nav').getBoundingClientRect();
  return { pg: { l: r.left, r: r.right, w: r.width }, nav: { l: nav.left, r: nav.right }, rad: parseFloat(getComputedStyle(pg).borderTopLeftRadius), inert: pg.inert, vw: innerWidth,
    ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, on: m.classList.contains('on') };
});

for (const vw of [375, 1280]) test(`à ${vw} px : la page glisse à gauche en carte arrondie, le menu reste un panneau à droite`, async () => {
  const p = await page({ viewport: { width: vw, height: 812 } });
  await p.goto(srv.url + CHEMIN);
  await p.evaluate(() => scrollTo({ top: 1000, behavior: 'instant' })); await p.waitForTimeout(150);
  await p.evaluate(() => scrollTo({ top: 900, behavior: 'instant' })); await p.waitForTimeout(700); // en remontant, l'en-tête revient
  await p.click('#mk-mb');
  await p.waitForTimeout(900);
  const s = await etat(p);
  assert.ok(s.on, 'menu ouvert');
  assert.ok(s.pg.w < vw * 0.95, `carte réduite (${s.pg.w})`);
  assert.ok(s.pg.l < 0 || s.pg.r < vw * 0.75, 'carte décalée vers la gauche');
  assert.ok(s.pg.r > 24, 'un bout de la page reste visible à gauche');
  assert.ok(s.rad >= 16, 'coins arrondis');
  assert.ok(s.nav.l > vw * 0.2, `le menu ne prend pas tout l’écran (gauche à ${s.nav.l})`);
  assert.ok(s.nav.l >= s.pg.r - 2, 'les liens ne passent pas sous la carte');
  assert.ok(s.inert, 'la page est inerte tant que le menu est ouvert');
  assert.equal(s.ov, 0, 'aucun débordement horizontal');
  const m = await p.evaluate(() => { const r = document.getElementById('mk-menu').getBoundingClientRect(), a = [...document.querySelectorAll('#mk-menu nav a')];
    return { w: r.width, fs: Math.max(...a.map(x => parseFloat(getComputedStyle(x).fontSize))), cur: a.filter(x => x.getAttribute('aria-current') === 'page').map(x => x.getAttribute('href')),
      cta: document.querySelector('#mk-menu .mk-menu-cta')?.getBoundingClientRect().height || 0, num: [...document.querySelectorAll('#mk-menu nav > a, #mk-menu nav > details > summary')].every(x => x.querySelector('svg.mk-menu-ic')) };
  });
  assert.ok(m.w > vw * 0.45 && m.w < vw * 0.55, `panneau ≈ 50 % (${m.w})`);
  assert.ok(m.fs <= (vw < 768 ? 20 : 30), `liens pas trop gros (${m.fs})`);
  assert.deepEqual(m.cur, ['/afro-plus-dc'], 'page en cours signalée');
  assert.ok(m.cta >= 44, 'bouton billets dans le panneau');
  assert.ok(m.num, 'liens avec icône');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(900);
  const f = await etat(p);
  assert.ok(!f.on && !f.inert);
  assert.equal(Math.round(f.pg.w), vw, 'carte revenue pleine largeur');
  assert.ok(Math.abs(await p.evaluate(() => scrollY) - 900) < 2, 'position de lecture conservée');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'mk-mb');
  assert.deepEqual(p.errs, []);
});

test('toucher la carte ferme le menu ; le bouton × du panneau aussi', async () => {
  const p = await page();
  await p.goto(srv.url + CHEMIN);
  await p.click('#mk-mb'); await p.waitForTimeout(900);
  await p.mouse.click(30, 400);
  await p.waitForTimeout(900);
  assert.equal(await p.getAttribute('#mk-mb', 'aria-expanded'), 'false');
  await p.click('#mk-mb'); await p.waitForTimeout(900);
  assert.equal(await p.evaluate(() => document.activeElement.closest('#mk-menu') !== null), true, 'focus dans le menu');
  await p.click('#mk-menu .mk-menu-x');
  await p.waitForTimeout(900);
  assert.equal(await p.getAttribute('#mk-mb', 'aria-expanded'), 'false');
  assert.deepEqual(p.errs, []);
});

test('Tab reste dans le panneau du menu', async () => {
  const p = await page();
  await p.goto(srv.url + CHEMIN);
  await p.click('#mk-mb'); await p.waitForTimeout(900);
  for (let i = 0; i < 12; i++) {
    await p.keyboard.press('Tab');
    assert.ok(await p.evaluate(() => !!document.activeElement.closest('#mk-menu')), `tab ${i} hors du menu`);
  }
});

test('mouvement réduit : aucun déplacement ni mise à l’échelle, le panneau reste à droite', async () => {
  const p = await page({ reducedMotion: 'reduce' });
  await p.goto(srv.url + CHEMIN);
  await p.click('#mk-mb'); await p.waitForTimeout(200);
  const r = await p.evaluate(() => ({ tf: getComputedStyle(document.querySelector('.mk-page')).transform, nav: document.querySelector('#mk-menu nav').getBoundingClientRect().left, vis: getComputedStyle(document.getElementById('mk-menu')).visibility }));
  assert.equal(r.tf, 'none');
  assert.equal(r.vis, 'visible');
  assert.ok(r.nav > 375 * 0.2);
});

test('Destinations : groupe dépliable qui réunit les villes et tous les événements ; plus de lien « Festival »', async () => {
  const p = await page({ viewport: { width: 1280, height: 800 }, hasTouch: false });
  await p.goto(srv.url + '/trips');
  await p.click('#mk-mb'); await p.waitForTimeout(900);
  const r = await p.evaluate(() => {
    const g = document.querySelector('#mk-menu nav details.mk-menu-grp');
    return { titre: g?.querySelector('summary .mk-menu-l')?.textContent.trim(), ouvert: g?.open, sous: [...(g?.querySelectorAll('.mk-menu-sub a') || [])].map(a => a.getAttribute('href')),
      haut: [...document.querySelectorAll('#mk-menu nav > a .mk-menu-l')].map(x => x.textContent.trim()) };
  });
  assert.equal(r.titre, 'Destinations');
  assert.ok(r.ouvert, 'déplié par défaut');
  assert.deepEqual(r.sous, ['/afronation', '/fete-de-la-musique', '/afro-plus-dc', '/#events']);
  assert.ok(!r.haut.includes('Festival') && !r.haut.includes('Events'), r.haut.join());
  await p.hover('#mk-menu .mk-menu-sub a[href="/fete-de-la-musique"]'); await p.waitForTimeout(600);
  const op = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#mk-menu .mk-menu-sub a[href="/fete-de-la-musique"] .mk-menu-ph')).opacity));
  assert.ok(op > 0.1, `photo de la destination au survol (${op})`);
  await p.click('#mk-menu summary'); await p.waitForTimeout(600); /* pliage animé */
  assert.equal(await p.evaluate(() => document.querySelector('#mk-menu details.mk-menu-grp').open), false, 'se replie');
  assert.deepEqual(p.errs, []);
});
