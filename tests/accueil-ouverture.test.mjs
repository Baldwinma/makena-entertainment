// Accueil : compte à rebours du haut en tuiles (jours, heures, minutes, secondes qui basculent)
// et ouverture « cinéma » : la photo dézoome, les lignes du titre montent une à une, contour / plein.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (w, h, o = {}) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(srv.url + '/', { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready); return p; };

for (const [w, h] of [[320, 640], [375, 812], [1280, 800]]) test(`${w} px : tuiles du compte à rebours lisibles, secondes qui basculent`, async () => {
  const p = await page(w, h);
  const r = await p.evaluate(() => { const nx = document.querySelector('.hero .nx'), t = [...nx.querySelectorAll('.cd > span')];
    return { n: t.length, u: t.map(x => x.querySelector('[data-u]').dataset.u).join(''), fonds: t.map(x => getComputedStyle(x).backgroundColor),
      lab: Math.min(...t.map(x => parseFloat(getComputedStyle(x.querySelector('small')).fontSize))), dedans: t.every(x => { const a = x.getBoundingClientRect(), c = nx.getBoundingClientRect(); return a.left >= c.left && a.right <= c.right; }),
      ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  assert.equal(r.n, 4); assert.equal(r.u, 'dhms');
  assert.ok(r.fonds.every(f => f !== 'rgba(0, 0, 0, 0)'), 'chaque unité dans sa tuile');
  assert.ok(r.lab >= 12, `étiquettes ≥ 12 px (${r.lab})`);
  assert.ok(r.dedans, 'tuiles dans la carte');
  assert.equal(r.ov, 0);
  /* hero K2 : la carte est posée sous le bouton — centrée sur téléphone, alignée à gauche (avec le bouton) sur ordinateur */
  const cx = await p.evaluate(() => { const a = document.querySelector('.hero .nx').getBoundingClientRect(), bt = document.querySelector('.hero .bt a').getBoundingClientRect(); return { centre: (a.left + a.right) / 2 - document.documentElement.clientWidth / 2, gauche: a.left - bt.left }; });
  if (w < 768) assert.ok(Math.abs(cx.centre) <= 4, `carte centrée (écart ${cx.centre}px)`);
  else assert.ok(Math.abs(cx.gauche) <= 4, `carte alignée sur le bouton (écart ${cx.gauche}px)`);
  const s0 = await p.textContent('.hero .nx [data-u="s"]');
  await p.waitForFunction(s => document.querySelector('.hero .nx [data-u="s"]').textContent !== s, s0, { timeout: 2500 });
  assert.ok(await p.evaluate(() => !!document.querySelector('.hero .nx .cd .tic')), 'la tuile qui change bascule');
  assert.deepEqual(p.errs, []);
});

test('ouverture : photo qui dézoome, lignes qui montent l’une après l’autre, inactives en contour', async () => {
  const p = await page(375, 812);
  /* la ligne active change avec un fondu de couleur : on lit quand aucun fondu n'est en cours */
  await p.waitForFunction(() => { const h = document.querySelector('.hero .trl'); return h.querySelector('.ln.on') && !h.getAnimations({ subtree: true }).some(a => a instanceof CSSTransition); });
  const r = await p.evaluate(() => { const l = [...document.querySelectorAll('.hero .ln')];
    return { anim: l.map(x => getComputedStyle(x).animationName), del: l.map(x => parseFloat(getComputedStyle(x).animationDelay)), hb: getComputedStyle(document.querySelector('#hb')).animationName,
      bt: getComputedStyle(document.querySelector('.hero .bt')).animationName, contour: l.map(x => [x.classList.contains('on'), parseFloat(getComputedStyle(x).webkitTextStrokeWidth), getComputedStyle(x).color]) }; });
  assert.ok(r.anim.every(a => a === 'ln-in'), r.anim.join());
  assert.ok(r.del[0] < r.del[1] && r.del[1] < r.del[2], 'une ligne après l’autre');
  assert.equal(r.hb, 'hb-in'); assert.equal(r.bt, 'bt-in');
  for (const [on, sw, c] of r.contour) {
    if (on) assert.equal(c, 'rgb(255, 255, 255)');
    else { assert.ok(sw >= 1, 'ligne inactive en contour'); assert.match(c, /rgba\(0, 0, 0, 0\)|transparent/); }
  }
  /* alignées à gauche, plus de ligne à droite */
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('.hero .ln')].every(x => getComputedStyle(x).textAlign !== 'right')));
});

test('mouvement réduit : aucune animation d’ouverture, titre plein', async () => {
  const p = await page(375, 812, { reducedMotion: 'reduce' });
  const r = await p.evaluate(() => [...document.querySelectorAll('.hero .ln, #hb, .hero .bt')].map(x => getComputedStyle(x).animationName));
  assert.ok(r.every(x => x === 'none'), r.join());
  /* le blanc est posé à l'image suivante (transition de 0,01 ms) : machine chargée, une lecture immédiate voit encore l'ancienne couleur */
  await p.waitForFunction(() => { const l = [...document.querySelectorAll('.hero .ln')]; return l.length > 0 && l.every(x => getComputedStyle(x).color === 'rgb(255, 255, 255)'); }, null, { timeout: 2000 });
});
