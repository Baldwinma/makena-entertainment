// Page soirée : le texte, les points et les règles d'entrée tiennent dans un billet de concert vertical (un seul gabarit
// pour toutes les soirées). Rien de ce que dit déjà le haut de page : ni date, ni horaire, ni lieu, ni prix ; les points
// « 10 PM till 4 AM » ou « Dress code: … » disparaissent. La bande détachable donne âge, tenue, adresse et renvoie aux billets.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium, serveur, horsLigne, rendu, RACINE } from './aide.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const PAGES = [...new Set(fs.readFileSync(RACINE + 'netlify/functions/lib/site/defauts.gen.mjs', 'utf8').match(/"\/events\/[a-z0-9-]+"/g).map(x => JSON.parse(x)))];
const HEURE = /\b\d{1,2}(:\d{2})?\s?(AM|PM)\b/i;

test('toutes les soirées : un billet vertical, sans date, horaire, lieu ni prix, sans points qui répètent le haut', async () => {
  assert.ok(PAGES.length >= 20, PAGES.length);
  for (const chemin of PAGES) {
    const h = await rendu(chemin);
    const m = h.match(/<section class="ev-tx" id="about">([\s\S]*?)<\/section>/);
    assert.ok(m, `${chemin} : section billet`);
    const bil = m[1];
    assert.match(bil, /class="ev-bil"/, chemin);
    assert.doesNotMatch(bil, /class="ev-bil-tear"><\/div>/, `${chemin} : pas de bande vide`);
    assert.doesNotMatch(bil.split('class="ev-bil-tear"')[1] || '', /\d\d\+/, `${chemin} : âge masqué, sauf case cochée dans l’admin (sans-mention-age.test.mjs)`);
    const pts = [...bil.matchAll(/<li class="ev-ck">([\s\S]*?)<\/li>/g)].map(x => x[1].replace(/<[^>]+>/g, ''));
    for (const p of pts) {
      assert.doesNotMatch(p, HEURE, `${chemin} : point horaire répété « ${p} »`);
      assert.doesNotMatch(p, /^\s*dress code\b/i, `${chemin} : point tenue répété « ${p} »`);
    }
    assert.doesNotMatch(bil.replace(/<p class="ev-p">[\s\S]*?<\/p>/, ''), /€|\$\d|\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (January|February|March|April|May|June|July|August|September|October|November|December)\b/, `${chemin} : ni prix ni date hors du texte`);
    assert.doesNotMatch(h, /class="ev-inf"/, `${chemin} : plus de grille d'infos à part`);
  }
});

test('All White Night : tenue sur la bande, âge masqué, « Get tickets » renvoie aux billets de la page', async () => {
  const h = await rendu('/events/portimao-2027-all-white-night');
  const tear = h.match(/<div class="ev-bil-tear">([\s\S]*?)<\/div><\/div>\s*<\/div>/)?.[1] || h.split('class="ev-bil-tear"')[1];
  assert.match(tear, /All white/i);
  assert.doesNotMatch(tear.split('</article>')[0], /18\+/);
  assert.match(tear, /href="#tickets"[^>]*>[\s\S]*?Get tickets/);
});

for (const schema of ['light', 'dark']) for (const w of [375, 1280]) test(`${schema} ${w} px : billet lisible, sans débordement, bouton 44 px qui remonte aux billets`, async () => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: schema }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/events/portimao-2027-all-white-night');
  const r = await p.evaluate(() => {
    const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgb = s => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const L = s => { const [r, g, b] = rgb(s).map(x => lin(x / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const C = (a, b2) => { const x = L(a), y = L(b2); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const bil = document.querySelector('.ev-bil'), top = bil.querySelector('.ev-bil-top'), cta = bil.querySelector('.ev-bil-tear a[href="#tickets"]');
    const fondTop = getComputedStyle(top).backgroundColor, fond = getComputedStyle(bil).backgroundColor;
    return { ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, larg: bil.getBoundingClientRect().width,
      titre: C(getComputedStyle(top.querySelector('h2')).color, fondTop), mono: C(getComputedStyle(top.querySelector('.mk-mono')).color, fondTop),
      texte: C(getComputedStyle(bil.querySelector('.ev-p')).color, fond), cta: cta.getBoundingClientRect().height,
      ctaC: C(getComputedStyle(cta).color, getComputedStyle(cta).backgroundColor) };
  });
  assert.equal(r.ov, 0);
  assert.ok(r.larg <= 720, `billet étroit comme un billet (${r.larg})`);
  for (const k of ['titre', 'mono', 'texte', 'ctaC']) assert.ok(r[k] >= 4.5, `${k} contraste ${r[k].toFixed(2)}`);
  assert.ok(r.cta >= 44, `bouton ${r.cta}px`);
  await p.click('.ev-bil-tear a[href="#tickets"]');
  await p.waitForTimeout(900);
  const t = await p.evaluate(() => document.querySelector('#tickets').getBoundingClientRect().top);
  assert.ok(t > -40 && t < 300, `billets en vue (${t})`);
  await ctx.close();
});
