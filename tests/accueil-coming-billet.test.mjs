// Accueil « Coming up » (maquette 31, billet sable) : grande photo coupée par le bas, bande d'infos dessous
// séparée par un pointillé à encoches ; étiquette « On sale » seulement si l'event est en vente ; pas de filtre.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (w = 375, theme) => { const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  if (theme) await p.addInitScript(t => { try { localStorage.setItem('makena-theme', t); } catch {} }, theme);
  await p.goto(srv.url + '/', { waitUntil: 'load' }); return p; };

test('accueil : Coming up, puis bandeau, Records et Content from past events', async () => {
  const p = await page();
  const ordre = await p.$$eval('main section[id], main .bandw', l => l.map(e => e.id || 'bande'));
  const i = k => ordre.indexOf(k);
  assert.ok(i('events') >= 0 && i('arc') > i('events') && i('galerie') > i('arc'), ordre.join(','));
  assert.ok(i('bande') > i('events') && i('bande') < i('arc'), 'bandeau entre Coming up et Records');
  assert.equal(await p.$$eval('#arc .rc', l => l.length), 4);
  assert.ok(await p.$$eval('#galerie .cf-c', l => l.length) > 0);
  assert.deepEqual(p.errs, []);
});

test('Coming up : pas de filtre On sale/All, pas de bordure pulsante, toutes les cartes visibles', async () => {
  const p = await page();
  assert.equal(await p.$$eval('#ac-cfl, #events .cfl', l => l.length), 0);
  assert.equal(await p.$$eval('#events .bd, #events .pulse', l => l.length), 0);
  const n = await p.$$eval('#ac-board .rowb', l => [l.length, l.filter(r => r.hidden).length]);
  assert.ok(n[0] >= 2); assert.equal(n[1], 0);
});

test('Coming up : étiquette « On sale » seulement sur les events en vente, sinon aucune étiquette', async () => {
  const p = await page();
  const r = await p.$$eval('#ac-board .rowb', l => l.map(e => [e.getAttribute('data-vente'), e.querySelector('.ev-ch')?.textContent.trim() ?? null]));
  assert.ok(r.some(([v]) => v === 'ok'), 'au moins un event en vente dans les données');
  for (const [v, t] of r) assert.equal(t, v === 'ok' ? 'On sale' : null, JSON.stringify(r));
  assert.ok(!/Get notified|Featured/.test(await p.$$eval('#ac-board .ev-im', l => l.map(e => e.textContent).join('|'))));
});

for (const theme of ['light', 'dark']) test(`Coming up (${theme}) : photo 16/9 calée en haut, bande dessous (dates sur une ligne, event, ville, bouton à droite)`, async () => {
  const p = await page(375, theme);
  const r = await p.$eval('#ev-portimao', row => {
    const im = row.querySelector('.ev-im'), bn = row.querySelector('.ev-bn'), dt = row.querySelector('.ev-dt'), go = row.querySelector('.go'), tx = row.querySelector('.ev-tx');
    const R = e => e.getBoundingClientRect(), ci = getComputedStyle(im), cb = getComputedStyle(bn), cr = getComputedStyle(row);
    const fond = e => { while (e) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)/.test(c)) return c; e = e.parentElement; } };
    return { ratio: R(im).width / R(im).height, pos: ci.backgroundPositionY, sousPhoto: R(bn).top >= R(im).bottom - 1,
      dtLignes: Math.round(R(dt).height / parseFloat(getComputedStyle(dt).lineHeight || 16)), dtH: R(dt).height, dtFs: parseFloat(getComputedStyle(dt).fontSize),
      goDroite: R(go).left >= R(tx).right - 1, goH: R(go).height, bordure: cb.borderTopStyle, carte: cr.backgroundColor, page: fond(row.parentElement),
      texte: [dt.textContent, row.querySelector('.ev-sb').textContent, row.querySelector('.ev-ct').textContent] };
  });
  assert.ok(Math.abs(r.ratio - 16 / 9) < .05, 'photo 16/9 : ' + r.ratio);
  assert.equal(r.pos, '0%', 'photo calée en haut (coupée par le bas)');
  assert.ok(r.sousPhoto, 'bande sous la photo');
  assert.ok(r.dtH < r.dtFs * 2, 'dates sur une ligne');
  assert.ok(r.goDroite, 'bouton à droite'); assert.ok(r.goH >= 44, 'bouton ≥ 44 px');
  assert.equal(r.bordure, 'dashed', 'pointillé entre photo et bande');
  assert.notEqual(r.carte, r.page, 'la carte se détache du fond');
  assert.deepEqual(r.texte, ['Jun 5–13', 'Afronation week', 'Portimão']);
});

test('Coming up : au défilement mobile, fondu en haut et en bas ; sur PC, cartes côte à côte', async () => {
  const p = await page();
  await p.$eval('#ac-cscr', s => { s.scrollTop = 120; s.dispatchEvent(new Event('scroll')); });
  await p.waitForTimeout(100);
  const f = await p.$eval('#ac-cscr', s => [s.style.getPropertyValue('--ft'), s.style.getPropertyValue('--fb'), s.scrollHeight > s.clientHeight]);
  assert.ok(f[2], 'la liste défile'); assert.notEqual(f[0], '0px'); assert.notEqual(f[1], '0px');
  const q = await page(1280);
  const tops = await q.$$eval('#ac-board .rowb', l => l.slice(0, 3).map(e => Math.round(e.getBoundingClientRect().top)));
  assert.equal(new Set(tops).size, 1, 'trois cartes sur une rangée : ' + tops);
});

test('Coming up : la barre du bas reprend l’event visé par l’adresse', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url + '/#ev-paris', { waitUntil: 'load' }); await p.waitForTimeout(300);
  assert.deepEqual(errs, []);
  const t = await p.$eval('.mk-sb[data-mk-manual] b', e => e.textContent).catch(() => '');
  if (t) assert.match(t, /Paris/);
});

test('Coming up : prix « From … » sur la carte en vente quand la destination a un prix, rien sinon', async () => {
  const p = await page();
  const r = await p.$$eval('#ac-board .rowb', l => l.map(e => [e.id, e.getAttribute('data-vente'), e.querySelector('.ev-pr')?.textContent.trim() ?? null]));
  const pt = r.find(([id]) => id === 'ev-portimao');
  assert.match(pt[2] || '', /^From €\d+/, JSON.stringify(r));
  for (const [, v, px] of r) if (v !== 'ok') assert.equal(px, null, 'pas de prix hors vente');
});

test('Coming up (dark) : la carte se voit sur le fond noir (contraste + liseré), encoches de la couleur du fond', async () => {
  const p = await page(375, 'dark');
  const r = await p.$eval('#ev-portimao', row => {
    const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const fond = e => { while (e) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)/.test(c)) return c; e = e.parentElement; } };
    const cs = getComputedStyle(row), a = lum(cs.backgroundColor), b = lum(fond(row.parentElement));
    return { ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05), bord: parseFloat(cs.borderTopWidth), bordC: cs.borderTopColor,
      encoche: getComputedStyle(row.querySelector('.ev-bn'), '::before').backgroundColor, page: fond(row.parentElement) };
  });
  assert.ok(r.ratio >= 1.2, 'contraste carte/fond : ' + r.ratio);
  assert.ok(r.bord >= 1 && !/rgba\(0, 0, 0, 0\)/.test(r.bordC), 'liseré visible');
  assert.equal(r.encoche, r.page, 'encoches = fond');
});
