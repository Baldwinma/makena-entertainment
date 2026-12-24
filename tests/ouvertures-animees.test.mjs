// Ouvertures et fermetures : ce qui s'ouvre arrive, ce qui se ferme repart ; rien ne reste bloqué ; mouvement réduit = immédiat.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

const lire = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); await srv.close(); });
/** Page de l'admin où l'on joue directement avec les modules d'ouverture. */
const admin = (reducedMotion, largeur = 390) => ouvrirAdmin(b, srv, { largeur, contexte: { reducedMotion } });
const ouvrir = (p, cle = 'essai') => p.evaluate(async c => {
  const m = await import('/assets/admin/ventes-panneau.js'); window.fermes = window.fermes || [];
  m.ouvrirPanneau({ titre: 'Essai ' + c, cle: c, surFermeture: () => window.fermes.push(c) }, Object.assign(document.createElement('p'), { textContent: 'Contenu' })); window.pan = m;
}, cle);
const etat = p => p.evaluate(() => { const d = document.querySelector('#vz-pan'); return { ouvert: d.open, part: d.classList.contains('mka-sort'), nom: getComputedStyle(d).animationName, fermes: window.fermes }; });

test('panneau de l’admin : monte à l’ouverture, redescend à la fermeture (bouton, voile, Échap), prévenu une seule fois', async () => {
  const p = await admin('no-preference');
  for (const [cle, fermer] of [['bouton', () => p.click('[data-vz-fermer]')], ['voile', () => p.mouse.click(190, 20)], ['echap', () => p.keyboard.press('Escape')]]) {
    await ouvrir(p, cle);
    assert.equal((await etat(p)).nom, 'vz-monte', cle);
    await p.waitForFunction(() => !document.querySelector('#vz-pan').getAnimations().some(a => a.playState === 'running'));
    await fermer();
    const e = await etat(p);
    assert.deepEqual([e.ouvert, e.part, e.nom], [true, true, 'vz-descend'], cle);
    await p.waitForFunction(() => !document.querySelector('#vz-pan').open);
    assert.equal((await etat(p)).part, false);
  }
  await p.waitForFunction(() => window.fermes.length === 3);
  assert.deepEqual((await etat(p)).fermes, ['bouton', 'voile', 'echap']);
  assert.deepEqual(p.errs, []); await p.close();
});

test('panneau rouvert pendant qu’il part : le nouveau reste, avec son contenu', async () => {
  const p = await admin('no-preference');
  await ouvrir(p, 'un'); await p.evaluate(() => window.pan.fermerPanneau()); await ouvrir(p, 'deux');
  await p.waitForTimeout(600);
  const e = await etat(p);
  assert.deepEqual([e.ouvert, e.part, e.fermes], [true, false, ['un']]);
  assert.equal(await p.textContent('#vz-pan-t'), 'Essai deux');
  await p.close();
});

test('ordinateur : le panneau vient de la droite et y repart', async () => {
  const p = await admin('no-preference', 1280);
  await ouvrir(p); assert.equal((await etat(p)).nom, 'vz-glisse');
  await p.evaluate(() => window.pan.fermerPanneau()); assert.equal((await etat(p)).nom, 'vz-repart');
  await p.close();
});

test('mouvement réduit : le panneau se ferme tout de suite', async () => {
  const p = await admin('reduce');
  await ouvrir(p); assert.equal((await etat(p)).nom, 'none');
  await p.click('[data-vz-fermer]'); assert.equal((await etat(p)).ouvert, false);
  await p.close();
});

test('volets et réglages : la hauteur s’anime dans les deux sens, un clic pendant le mouvement repart de là', async () => {
  const p = await admin('no-preference');
  await p.evaluate(async () => {
    const zone = Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;z-index:99;background:#222' }); document.body.append(zone);
    zone.innerHTML = '<details id="v"><summary>Titre <button type="button">B</button></summary><div style="height:200px">x</div></details><div id="m" hidden><div style="height:120px">y</div></div>';
    window.ouv = await import('/assets/admin/ouverture.js');
  });
  const v = () => p.evaluate(() => { const d = document.querySelector('#v'); return { ouvert: d.open, bouge: d.getAnimations().length, h: d.offsetHeight }; });
  await p.click('#v summary button'); assert.equal((await v()).ouvert, false, 'bouton du titre : ne plie pas');
  const titre = () => p.click('#v summary', { position: { x: 5, y: 5 } });
  await titre(); assert.equal((await v()).bouge, 1);
  await p.waitForFunction(() => !document.querySelector('#v').getAnimations().length); assert.ok((await v()).h >= 200);
  await titre(); await titre(); /* fermé puis rouvert aussitôt */
  await p.waitForTimeout(700); assert.deepEqual([(await v()).ouvert, (await v()).h >= 200], [true, true]);
  await titre(); await p.waitForFunction(() => !document.querySelector('#v').open); assert.ok((await v()).h < 80);
  const m = await p.evaluate(async () => {
    const n = document.querySelector('#m'), { montrer } = window.ouv, attendre = ms => new Promise(r => setTimeout(r, ms)), r = [];
    n.hidden = false; montrer(n, false); r.push(n.hidden, n.getAnimations().length); /* premier appel : posé, pas animé */
    montrer(n, true); r.push(n.getAnimations().length); await attendre(400); r.push(n.hidden, n.offsetHeight);
    montrer(n, false); montrer(n, true); await attendre(500); r.push(n.hidden, n.offsetHeight, n.style.overflow);
    montrer(n, false); await attendre(400); r.push(n.hidden); return r;
  });
  assert.deepEqual(m, [true, 0, 1, false, 120, false, 120, '', true]);
  await p.close();
});

test('site : fondu de page à page sans mouvement réduit, l’affiche fait le trajet, /links garde ses vagues', async () => {
  const css = lire('assets/socle/socle.css');
  assert.match(lire('netlify/functions/lib/site/rendu.mjs'), /prefers-reduced-motion:no-preference\)\{@view-transition\{navigation:auto\}\}/);
  assert.match(css, /::view-transition\{pointer-events:none\}/);
  assert.match(lire('assets/site/liens.css'), /::view-transition-old\(root\),::view-transition-new\(root\)\{animation:none\}/);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' }), p = await ctx.newPage();
  await p.goto(srv.url + '/portimao');
  await p.evaluate(() => { document.addEventListener('click', e => e.preventDefault(), { once: true }); const a = document.querySelector('.fs-ev a[href]:not([href^="#"])'); if (!a) { const n = document.querySelector('.fs-ev h4,.fs-ev'); n.insertAdjacentHTML('beforeend', '<a id="essai" href="/x">x</a>'); } (a || document.querySelector('#essai')).click(); });
  assert.equal(await p.evaluate(() => document.querySelectorAll('.fs-th[style*="mk-affiche"]').length), 1);
  await ctx.close();
});

test('de page à page : la transition part sur chaque sorte de page (règle dans <head>), sans erreur', async () => {
  const c = await b.newContext({ viewport: { width: 375, height: 800 }, reducedMotion: 'no-preference' });
  await c.addInitScript(() => addEventListener('pagereveal', e => { window.mkVue = !!e.viewTransition; }));
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url + '/portimao');
  for (const u of ['/', '/contact', '/events/welcome-party', '/trips', '/links', '/portimao']) {
    await p.evaluate(x => { location.href = x; }, u); await p.waitForURL('**' + u); await p.waitForFunction(() => window.mkVue !== undefined);
    assert.equal(await p.evaluate(() => window.mkVue), true, u); await p.waitForTimeout(500);
  }
  assert.deepEqual(errs, []); await c.close();
});
