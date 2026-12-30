// Pass de la page destination : texte d'urgence court, release en cours mise en avant (jamais de part restante ni de
// quantités), phases passées visibles + « More to come », prix comparé aux billets seuls, boutons alignés et animés.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, serveur, horsLigne, rendu, enVente, RACINE } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const palier = (id, name, amount, o = {}) => ({ id, name, amount, currency: 'eur', soldOut: false, lowInventory: false, active: false, reste: 100, ...o });
/* Golden Hour : Community épuisée, Early Bird en cours (78 % restants), encore 4 releases après */
const DISPO = { events: [
  { ticketId: 'pt27_pass_3', soldOut: false, tiers: [palier('pass_r1', 'Community Release', 3900, { soldOut: true, reste: 5 }), palier('pass_r2', 'Early Bird', 4900, { active: true, reste: 80 })] },
  { ticketId: 'pt27_pass_5', soldOut: false, tiers: [palier('pass_r1', 'Community Release', 5900, { active: true, lowInventory: true, reste: 5 })] },
  { ticketId: 'pt27_pass_all', soldOut: false, tiers: [palier('pass_r1', 'Community Release', 14900, { active: true, reste: 95 })] },
  ...['welcome_party', 'red_flag_party', 'closing_night', 'sunday_funday'].map(s => ({ ticketId: 'pt27_' + s, soldOut: false, tiers: [palier('tier_1', 'Community Release', 2500, { active: true })] })),
].map(v => ({ ...v, activeTier: v.tiers.find(t => t.active) || null })) };

const page = async ({ w = 375, h = 900, srv: s = srv, ...o } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, ...o }); await horsLigne(ctx);
  await ctx.route('**/.netlify/functions/ticket-availability', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DISPO) }));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(s.url + '/portimao', { waitUntil: 'load' });
  await p.locator('[data-pass="pt27_pass_3"] .pk-ph li.now').waitFor();
  return p;
};

test('texte d’urgence : plus de « Passes go on sale », deux lignes au plus', async () => {
  const h = await rendu('/portimao');
  assert.doesNotMatch(h, /Passes go on sale/);
  for (const w of [375, 1280]) {
    const p = await page({ w });
    const r = await p.evaluate(() => { const el = document.querySelector('.pk-in0'), cs = getComputedStyle(el); return { l: el.getBoundingClientRect().height / parseFloat(cs.lineHeight), t: parseFloat(cs.fontSize) }; });
    assert.ok(r.l <= 2.1, `${w} : ${r.l.toFixed(1)} lignes`);
    assert.ok(r.t >= 14);
    await p.context().close();
  }
});

test('release en cours : jamais de part restante en % ni de quantités ; « a few tickets left » seulement à la fin', async () => {
  const p = await page();
  const t = id => p.locator(`[data-pass="${id}"] .pk-rel`).textContent();
  assert.equal((await t('pt27_pass_3')).trim(), '', '80 % restants : rien n’est dit');
  assert.match(await t('pt27_pass_5'), /few tickets left at this price/i);
  assert.equal((await t('pt27_pass_all')).trim(), '', '97 % restants : rien à dire');
  const txt = await p.locator('#passes').textContent();
  assert.doesNotMatch(txt, /\b(78|4|97) (left|tickets|spots)/i);
  assert.doesNotMatch(txt, /% left/i);
  const r = await p.evaluate(() => { const c = document.querySelector('[data-pass="pt27_pass_5"]'); return { rel: c.querySelector('.pk-rel').getBoundingClientRect().top, ph: c.querySelector('.pk-ph').getBoundingClientRect().bottom, now: getComputedStyle(c.querySelector('.pk-ph li.now')).fontWeight }; });
  assert.ok(r.rel >= r.ph - 1, 'juste sous les releases');
  for (const id of ['pt27_pass_5']) assert.ok(await p.locator(`[data-pass="${id}"] .pk-rel`).evaluate(e => e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).fontSize) * 2 && e.scrollWidth <= e.clientWidth + 1), `${id} : une ligne`);
  await p.context().close();
});

test('part restante : la case de la page destination (Admin) la remontre, sans quantités', async () => {
  const cle = 'site:page:en:portimao', c = JSON.parse((await enVente(cle)) || fs.readFileSync(path.join(RACINE, 'donnees/pages/portimao.json'), 'utf8'));
  const { schema } = await import('../netlify/functions/lib/site/modeles/festival.mjs');
  const champ = schema.find(x => x.cle === 'packages').champs.find(x => x.cle === 'reste_visible');
  assert.equal(champ.type, 'booleen'); assert.equal(champ.defaut, false, 'masquée au départ');
  const v = JSON.stringify({ ...c, packages: { ...c.packages, reste_visible: true } });
  const s = await serveur(async k => (k === cle ? v : enVente(k)));
  try {
    const p = await page({ srv: s });
    assert.match(await p.locator('[data-pass="pt27_pass_3"] .pk-rel').textContent(), /^80% left at this price$/i);
    await p.context().close();
  } finally { s.close(); }
});

test('phases : releases passées visibles, « More to come » quand plus de deux restent, défilement sans barre', async () => {
  for (const w of [375, 1280]) {
    const p = await page({ w });
    const r = await p.evaluate(() => [...document.querySelectorAll('.pk-c')].map(c => {
      const vis = [...c.querySelectorAll('.pk-ph li')].filter(e => e.offsetParent), ph = c.querySelector('.pk-ph'), cs = getComputedStyle(ph);
      return { id: c.dataset.pass, cl: vis.map(e => e.className || 'next'), mtc: vis.some(e => e.classList.contains('pk-mtc')), defile: cs.overflowX, barre: cs.scrollbarWidth, lignes: new Set(vis.map(e => Math.round(e.getBoundingClientRect().top))).size, nowVu: (() => { const n = c.querySelector('.pk-ph li.now'); if (!n) return true; const a = n.getBoundingClientRect(), z = ph.getBoundingClientRect(); return a.left >= z.left - 1 && a.right <= z.right + 1; })() };
    }));
    const g = r.find(x => x.id === 'pt27_pass_3');
    assert.deepEqual(g.cl.filter(x => x !== 'pk-mtc'), ['done', 'now', 'next', 'next'], `${w} : passée + en cours + deux suivantes`);
    assert.ok(g.mtc, `${w} : More to come`);
    for (const x of r) { assert.equal(x.lignes, 1, `${w} ${x.id} : une ligne`); assert.equal(x.defile, 'auto'); assert.equal(x.barre, 'none'); assert.ok(x.nowVu, `${w} ${x.id} : release en cours visible`); }
    assert.match(await p.locator('[data-pass="pt27_pass_3"] .pk-mtc').textContent(), /more to come/i);
    await p.context().close();
  }
});

test('prix : plus de prix par soirée, comparaison aux billets seuls sur la ligne du prix', async () => {
  const h = await rendu('/portimao');
  assert.doesNotMatch(h, /a party<\/span>/);
  const p = await page();
  const r = await p.evaluate(() => [...document.querySelectorAll('.pk-c')].map(c => {
    const b = c.querySelector('.pk-px b').getBoundingClientRect(), k = c.querySelector('.pk-cmp');
    const kr = k && k.getBoundingClientRect();
    return { id: c.dataset.pass, pp: !!c.querySelector('.pk-pp'), txt: k ? k.textContent : '', barre: k && getComputedStyle(k.querySelector('s')).textDecorationLine, ligne: kr && kr.top < b.bottom && kr.bottom > b.top && kr.left >= b.right - 1 };
  }));
  for (const x of r) {
    assert.ok(!x.pp, `${x.id} : prix par soirée retiré`);
    assert.match(x.txt, /single tickets/i, x.id);
    assert.match(x.barre, /line-through/);
    assert.ok(x.ligne, `${x.id} : sur la ligne du prix`);
  }
  const g = r.find(x => x.id === 'pt27_pass_3'), v = +g.txt.match(/€(\d+)/)[1];
  assert.ok(v > 49, `billets seuls (${v} €) plus chers que le pass (49 €)`);
  await p.context().close();
});

test('boutons : au même endroit sur toutes les cartes, et qui se pressent seuls (sauf mouvement réduit)', async () => {
  for (const w of [375, 1280]) {
    const p = await page({ w });
    await p.evaluate(() => document.querySelector('.pk-top .pk-stub').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await p.waitForSelector('.pk-vue'); /* seul le bouton de la carte à l'écran est animé */
    const r = await p.evaluate(() => { const bs = [...document.querySelectorAll('.pk-c .pk-stub .mk-btn:not([hidden])')].map(x => x.getBoundingClientRect()); return { bas: bs.map(x => Math.round(x.bottom)), h: bs.map(x => Math.round(x.height)), anim: getComputedStyle(document.querySelector('.pk-vue .pk-stub .mk-btn:not([hidden])')).animationName }; });
    assert.ok(Math.max(...r.bas) - Math.min(...r.bas) <= 1, `${w} : boutons alignés ${r.bas}`);
    assert.equal(new Set(r.h).size, 1, `${w} : même hauteur ${r.h}`);
    assert.notEqual(r.anim, 'none', 'animation de pression');
    await p.context().close();
  }
  const p = await page({ reducedMotion: 'reduce' });
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.pk-c .pk-stub .mk-btn:not([hidden])')).animationName), 'none');
  await p.context().close();
});

test('« Just one night? » : flèche dessinée, centrée sur le texte', async () => {
  const h = await rendu('/portimao');
  assert.doesNotMatch(h, /<i aria-hidden="true">↓<\/i>/);
  const p = await page();
  const r = await p.evaluate(() => { const a = document.querySelector('.pk-un'), s = a.querySelector('svg').getBoundingClientRect(), t = a.querySelector('span').getBoundingClientRect(); return Math.abs((s.top + s.bottom) / 2 - (t.top + t.bottom) / 2); });
  assert.ok(r <= 2, `décalage ${r}px`);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});
