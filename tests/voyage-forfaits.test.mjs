// Page trip : carte d'embarquement en haut (comme la page destination) et forfaits selon la maquette
// (tableau « ce qui est compris » par formule, puis cartes empilées sur téléphone).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const ouvre = async (chemin, w, sombre) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: sombre ? 'dark' : 'light' }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', x => p.errs.push(String(x)));
  await p.goto(srv.url + chemin); return p;
};

for (const w of [375, 1280]) test(`/jamaica à ${w} px : dates et lieu en carte d'embarquement, plus de pastilles`, async () => {
  const p = await ouvre('/jamaica', w);
  const r = await p.evaluate(() => {
    const c = document.querySelector('#top .fs-bp'), a = document.querySelector('#top .fs-accroche');
    return { texte: c ? c.textContent.replace(/\s+/g, ' ') : '', pastilles: document.querySelectorAll('#top .fs-faits').length,
      avant: !!c && !!(c.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING), pin: !!c?.querySelector('.fs-bp-pin'),
      ov: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  assert.match(r.texte, /Check-in/); assert.match(r.texte, /Check-out/); assert.match(r.texte, /7 days/); assert.match(r.texte, /Jamaica/); assert.match(r.texte, /2027/); assert.doesNotMatch(r.texte, /Jamaica, Jamaica/);
  assert.equal(r.pastilles, 0); assert.ok(r.avant, 'la carte vient avant la description'); assert.ok(r.pin);
  assert.equal(r.ov, 0); assert.deepEqual(p.errs, []);
});

test('/afriskii : tableau « ce qui est compris » par formule, formule vedette surlignée, option à part', async () => {
  const p = await ouvre('/afriskii', 375);
  const r = await p.evaluate(() => {
    const t = document.querySelector('#prix .vo-cmp');
    if (!t) return null;
    const ligne = [...t.querySelectorAll('tbody tr')].find(x => /Rich All White Party/.test(x.textContent));
    return { cols: [...t.querySelectorAll('thead th')].map(x => x.textContent.trim()), top: [...t.querySelectorAll('thead th')].findIndex(x => x.classList.contains('is-top')),
      rich: [...ligne.querySelectorAll('td')].map(x => x.textContent.trim()), lignes: t.querySelectorAll('tbody tr').length,
      diner: [...[...t.querySelectorAll('tbody tr')].find(x => /Sunday group dinner/.test(x.textContent)).querySelectorAll('td')].map(x => x.querySelector('svg') ? 'oui' : 'non'),
      petit: [...t.querySelectorAll('th,td')].filter(x => parseFloat(getComputedStyle(x).fontSize) < 12).length,
      large: t.scrollWidth - t.parentElement.clientWidth, ov: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  assert.ok(r, 'tableau présent');
  assert.deepEqual(r.cols, ['Après Ski All Access', 'Stay Slay', 'Snow Escape (solo)']);
  assert.equal(r.top, 1, 'colonne Stay Slay surlignée');
  assert.equal(r.rich.length, 3); assert.deepEqual(r.diner, ['non', 'oui', 'oui']);
  assert.equal(r.lignes, 9); assert.equal(r.petit, 0);
  assert.ok(r.large <= 0, 'le tableau tient dans la largeur'); assert.equal(r.ov, 0); assert.deepEqual(p.errs, []);
});

test('/afriskii : cartes en ligne horizontale sur téléphone (comme les pass), sans la liste déjà dans le tableau, boutons de 44 px', async () => {
  const p = await ouvre('/afriskii', 375);
  const r = await p.evaluate(() => {
    const g = document.querySelector('#prix .vo-pxs'), c = [...g.children].map(x => x.getBoundingClientRect());
    return { defile: g.scrollWidth - g.clientWidth, ligne: c.every((x, i) => !i || (x.left >= c[i - 1].right && Math.abs(x.top - c[0].top) < 2)), pts: [...g.children].map(x => x.querySelectorAll('.vo-pts li').length),
      petits: [...document.querySelectorAll('#prix a, #prix button')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 44).length,
      h: document.getElementById('prix').getBoundingClientRect().height - ((document.querySelector('#prix .sj-ici') || { getBoundingClientRect: () => ({ height: 0 }) }).getBoundingClientRect().height), ov: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  assert.ok(r.defile > 20, 'les cartes défilent horizontalement'); assert.ok(r.ligne, 'cartes côte à côte');
  assert.deepEqual(r.pts, [0, 0, 0, 3], 'seule l’option garde sa liste');
  assert.equal(r.petits, 0); assert.ok(r.h < 1300, `zone des prix (hors réservation) ${r.h}px`); assert.equal(r.ov, 0);
});

test('/afriskii sombre : tableau lisible, colonne vedette en cyan', async () => {
  const p = await ouvre('/afriskii', 375, true);
  const r = await p.evaluate(() => { const t = document.querySelector('#prix .vo-cmp'), h = t.querySelector('thead th.is-top'); return { fond: getComputedStyle(t.parentElement).backgroundColor, tete: getComputedStyle(h).backgroundColor, texte: getComputedStyle(t.querySelector('tbody th')).color }; });
  assert.notEqual(r.fond, 'rgb(255, 255, 255)'); assert.equal(r.tete, 'rgb(51, 195, 214)'); assert.equal(r.texte, 'rgb(243, 235, 221)');
});
