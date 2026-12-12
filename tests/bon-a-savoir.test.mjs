// « Good to know » (maquette 2) : cartes à faire défiler (doigt, souris), icônes premium numérotées, barre de progression,
// apparition décalée (aucune en mouvement réduit), textes enrichis repris des faits du site.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ouvrir = async (w, rm = 'reduce') => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: rm }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await p.evaluate(() => document.querySelector('#know').scrollIntoView());
  return { p, ctx };
};

for (const w of [375, 1280]) test(`${w}px : une bande de cartes qui défile, sans débordement de page`, async () => {
  const { p, ctx } = await ouvrir(w);
  const r = await p.evaluate(() => {
    const l = document.querySelector('#know .fs-gl'), cs = getComputedStyle(l);
    const cartes = [...l.querySelectorAll('.fs-gi')];
    return { snap: cs.scrollSnapType, defile: l.scrollWidth > l.clientWidth + 20, n: cartes.length,
      complet: cartes.every(c => c.querySelector('.fs-ico svg') && c.querySelector('h3')?.textContent.trim() && c.querySelector('p')?.textContent.trim() && c.querySelector('.fs-gn')),
      larg: cartes[0].getBoundingClientRect().width, barre: !!document.querySelector('#know .fs-gb i'),
      page: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      petit: Math.min(...cartes.flatMap(c => [...c.querySelectorAll('h3,p,.fs-gn')]).map(x => parseFloat(getComputedStyle(x).fontSize))) };
  });
  assert.match(r.snap, /x/);
  assert.ok(r.defile, 'la bande défile');
  assert.ok(r.n >= 6, `${r.n} cartes`);
  assert.ok(r.complet, 'icône, numéro, titre, texte sur chaque carte');
  assert.ok(r.larg >= 240 && r.larg <= 360, `largeur de carte ${r.larg}`);
  assert.ok(r.barre, 'barre de progression');
  assert.ok(r.page, 'aucun débordement de page');
  assert.ok(r.petit >= 12, `texte ≥ 12px (${r.petit})`);
  assert.deepEqual(p.errs, []);
  await ctx.close();
});

test('à la souris, la bande se fait glisser et la barre avance', async () => {
  const { p, ctx } = await ouvrir(1280);
  const l = p.locator('#know .fs-gl');
  const bx = await l.boundingBox();
  const w0 = await p.evaluate(() => document.querySelector('#know .fs-gb i').getBoundingClientRect().width);
  await p.mouse.move(bx.x + bx.width - 60, bx.y + bx.height / 2); await p.mouse.down();
  await p.mouse.move(bx.x + 100, bx.y + bx.height / 2, { steps: 8 }); await p.mouse.up();
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => ({ s: document.querySelector('#know .fs-gl').scrollLeft, w: document.querySelector('#know .fs-gb i').getBoundingClientRect().width }));
  assert.ok(r.s > 100, `défilé de ${r.s}px`);
  assert.ok(r.w > w0, 'la barre avance');
  await ctx.close();
});

test('apparition décalée des cartes ; rien de caché en mouvement réduit', async () => {
  const { p, ctx } = await ouvrir(1280, 'no-preference');
  const r = await p.evaluate(() => [...document.querySelectorAll('#know .fs-gi')].map(c => getComputedStyle(c).transitionDelay));
  assert.ok(new Set(r).size > 2, `délais décalés (${r.join(' ')})`);
  await ctx.close();
  const { p: p2, ctx: c2 } = await ouvrir(375);
  const o = await p2.evaluate(() => [...document.querySelectorAll('#know .fs-gi')].map(c => getComputedStyle(c).opacity));
  assert.ok(o.every(x => x === '1'), 'tout visible');
  await c2.close();
});

test('textes : faits du site (Faro, 18+, dates, horaires, dress codes, pass)', async () => {
  const { p, ctx } = await ouvrir(375);
  const t = await p.evaluate(() => document.querySelector('#know').innerText);
  for (const m of [/Faro/, /18\+/, /June 5/, /10 PM/, /All White/, /3X Access/]) assert.match(t, m);
  await ctx.close();
});

for (const [th, ordre] of [['light', ['org', 'pink', 'tide']], ['dark', ['teal', 'pink', 'org']]]) test(`couleurs des icônes en thème ${th} : ${ordre.join(', ')}`, async () => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: th, reducedMotion: 'reduce' }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  const r = await p.evaluate(o => {
    const v = n => getComputedStyle(document.documentElement).getPropertyValue('--' + n).trim().toLowerCase();
    return [...document.querySelectorAll('#know .fs-ico')].slice(0, 3).map((i, k) => getComputedStyle(i).getPropertyValue('--t').trim().toLowerCase() === v(o[k]) || getComputedStyle(i).color === getComputedStyle(document.body).getPropertyValue('color') && false);
  }, ordre);
  const c = await p.evaluate(o => { const t = document.createElement('i'); document.body.append(t); return [...document.querySelectorAll('#know .fs-ico')].slice(0, 3).map((i, k) => { t.style.color = `var(--${o[k]})`; return getComputedStyle(i).color === getComputedStyle(t).color; }); }, ordre);
  assert.deepEqual(c, [true, true, true], JSON.stringify(r));
  await ctx.close();
});
