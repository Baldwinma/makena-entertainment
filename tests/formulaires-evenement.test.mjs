// Pages Sign up, Contact et Ambassador : la carte du prochain événement passe en premier (photo, dates, lieu,
// description, compte à rebours, bouton bien visible), puis le titre, les photos, les avantages en cartes et le formulaire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const page = async (chemin, w = 375, theme = 'light') => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: theme }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  return p;
};

test('schéma formulaire : le prochain événement a un lieu, un texte et une photo modifiables', () => {
  const c = MODELES.formulaire.schema.find(x => x.cle === 'cible');
  assert.deepEqual(c.champs.map(x => x.cle), ['destination', 'titre', 'debut', 'fin', 'lieu', 'texte', 'photo', 'photo_alt', 'lien', 'bouton']);
});

for (const chemin of ['/sign-up', '/contact', '/ambassador']) test(`${chemin} : la carte du prochain événement est complète`, async () => {
  const p = await page(chemin);
  const r = await p.evaluate(() => {
    const c = document.querySelector('.fo-ev'); if (!c) return null;
    const t = s => (c.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim();
    const bt = c.querySelector('a.fo-ev-bt'), q = bt.getBoundingClientRect(), cd = c.querySelector('.fs-cd');
    const top = s => Math.round(c.querySelector(s).getBoundingClientRect().top), tx = c.querySelector('.fo-ev-t');
    return { memeLigne: Math.abs(top('.fo-ev-d') - top('.fo-ev-l')) <= 2, lignes: tx.getBoundingClientRect().height / parseFloat(getComputedStyle(tx).lineHeight), sec: !!c.querySelector('.fs-cd [data-u="s"]'), nom: t('.fo-ev-n'), date: t('.fo-ev-d'), lieu: t('.fo-ev-l'), texte: t('.fo-ev-t'), photo: getComputedStyle(c.querySelector('.fo-ev-ph')).backgroundImage, cd: !cd.hidden && cd.getBoundingClientRect().height > 20,
      bt: { href: bt.getAttribute('href'), t: bt.textContent.trim(), h: q.height, part: q.width / c.getBoundingClientRect().width, bg: getComputedStyle(bt).backgroundColor } };
  });
  assert.ok(r, 'carte .fo-ev présente');
  assert.equal(r.nom, 'Makena returns to Portimão');
  assert.ok(r.memeLigne, 'date et lieu sur une seule ligne');
  assert.ok(r.lignes <= 2.1, `description sur deux lignes au plus (${r.lignes})`);
  assert.ok(r.sec, 'le compte à rebours a des secondes');
  const s0 = await p.$eval('.fo-ev [data-u="s"]', e => e.textContent); await p.waitForFunction(a => document.querySelector('.fo-ev [data-u="s"]').textContent !== a, s0, { timeout: 3000 });
  assert.equal(r.date, 'Jun 5–13, 2027');
  assert.equal(r.lieu, 'Portimão, Portugal');
  assert.ok(r.texte.length > 30, 'une petite description');
  assert.match(r.photo, /boat\.webp/);
  assert.ok(r.cd, 'compte à rebours visible');
  assert.equal(r.bt.href, '/afronation');
  assert.ok(r.bt.h >= 48 && r.bt.part > .8, `bouton bien visible (${r.bt.h}px, ${Math.round(r.bt.part * 100)} % de la carte)`);
  assert.notEqual(r.bt.bg, 'rgba(0, 0, 0, 0)');
  assert.deepEqual(p.errs, []);
});

for (const chemin of ['/sign-up', '/contact', '/ambassador']) test(`${chemin} sur téléphone : titre et description, puis événement, photos, avantages, formulaire`, async () => {
  const p = await page(chemin);
  const tops = await p.evaluate(() => ['.fo-h1', '.fo-top .vo-intro', '.fo-ev', '.fo-mur', '.fo-pts', '.fo-carte'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().top + scrollY)));
  assert.deepEqual(tops, [...tops].sort((a, b) => a - b), `ordre : ${tops}`);
});

for (const [chemin, w] of [['/sign-up', 375], ['/sign-up', 1280], ['/contact', 375], ['/ambassador', 1280]]) for (const theme of ['light', 'dark']) test(`${chemin} à ${w} px (${theme}) : avantages en cartes, sans débordement`, async () => {
  const p = await page(chemin, w, theme);
  const r = await p.evaluate(() => ({ pts: [...document.querySelectorAll('.fo-pts li')].map(li => { const cs = getComputedStyle(li), ic = li.querySelector('.fo-ic-b'); return { bg: cs.backgroundColor, r: parseFloat(cs.borderRadius), ic: ic ? ic.getBoundingClientRect().width : 0, t: parseFloat(cs.fontSize), w: parseInt(cs.fontWeight, 10) }; }), ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
  assert.ok(r.pts.length >= 2);
  for (const x of r.pts) { assert.notEqual(x.bg, 'rgba(0, 0, 0, 0)'); assert.ok(x.r >= 14); assert.ok(x.ic >= 36, `pastille d’icône de ${x.ic}px`); assert.ok(x.t >= 15 && x.w >= 600); }
  assert.equal(r.ov, 0);
});
