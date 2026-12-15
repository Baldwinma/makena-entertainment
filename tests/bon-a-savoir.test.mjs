// « Plan your week » (maquette F3, 2026-12-13) : les infos pratiques en liste compacte, puis les guides en tuiles
// de couleur. Bloc activé ici (interrupteur de l'admin) ; masqué par défaut (voir destination-epuree.test.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, serveur, horsLigne, RACINE } from './aide.mjs';

const PORTIMAO = JSON.parse(readFileSync(join(RACINE, 'donnees/pages/portimao.json'), 'utf8'));
let srv, b;
before(async () => { srv = await serveur(async k => (k === 'site:page:en:portimao' ? JSON.stringify({ ...PORTIMAO, plan_actif: true }) : null)); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ouvrir = async (w, o = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce', ...o }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/afronation', { waitUntil: 'load' });
  await p.evaluate(() => document.querySelector('#plan').scrollIntoView());
  return { p, ctx };
};

for (const w of [375, 1280]) test(`${w}px : liste lisible d'un coup d'œil, tuiles des guides, rien de trop petit`, async () => {
  const { p, ctx } = await ouvrir(w);
  const r = await p.evaluate(() => {
    const s = document.getElementById('plan'), lis = [...s.querySelectorAll('.fs-pl li')];
    return {
      complet: lis.every(li => li.querySelector('.fs-ico svg') && li.querySelector('h3')?.textContent.trim() && li.querySelector('p')?.textContent.trim()),
      cadre: getComputedStyle(s.querySelector('.fs-pl')).borderTopWidth !== '0px',
      tuiles: [...s.querySelectorAll('.fs-pg2 a')].map(a => getComputedStyle(a).backgroundColor),
      petit: Math.min(...[...s.querySelectorAll('h3,p,span,b')].filter(x => x.textContent.trim()).map(x => parseFloat(getComputedStyle(x).fontSize))),
      page: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    };
  });
  assert.ok(r.complet, 'icône, titre, texte sur chaque ligne');
  assert.ok(r.cadre, 'liste dans un cadre');
  assert.equal(r.tuiles.length, 4);
  assert.ok(r.tuiles.every(c => c !== 'rgba(0, 0, 0, 0)'), 'tuiles en couleur');
  assert.ok(r.petit >= 12, `texte ≥ 12px (${r.petit})`);
  assert.ok(r.page, 'aucun débordement de page');
  assert.deepEqual(p.errs, []);
  await ctx.close();
});

test('textes : faits du site (Faro, 18+, dates, horaires, dress codes, pass)', async () => {
  const { p, ctx } = await ouvrir(375);
  const t = await p.evaluate(() => document.querySelector('#plan').innerText);
  for (const m of [/Faro/, /18\+/, /June 5/, /10 PM/, /All White/, /3X Access/]) assert.match(t, m);
  await ctx.close();
});

/* icônes : cyan foncé (tide) en clair ; tuiles : cyan vif (teal) pour garder le texte foncé lisible dessus */
for (const [th, ordre, tuiles] of [['light', ['org', 'pink', 'tide'], ['org', 'pink', 'teal']], ['dark', ['teal', 'pink', 'org'], ['teal', 'pink', 'org']]]) test(`couleurs en thème ${th} : ${ordre.join(', ')}`, async () => {
  const { p, ctx } = await ouvrir(1280, { colorScheme: th });
  const r = await p.evaluate(([o, g]) => {
    const t = document.createElement('i'); document.body.append(t);
    const egal = (el, v, prop) => { t.style.color = `var(--${v})`; return getComputedStyle(el)[prop] === getComputedStyle(t).color; };
    return {
      icones: [...document.querySelectorAll('#plan .fs-pl .fs-ico')].slice(0, 3).map((i, k) => egal(i, o[k], 'color')),
      tuiles: [...document.querySelectorAll('#plan .fs-pg2 a')].slice(0, 3).map((a, k) => egal(a, g[k], 'backgroundColor')),
    };
  }, [ordre, tuiles]);
  assert.deepEqual(r.icones, [true, true, true]);
  assert.deepEqual(r.tuiles, [true, true, true]);
  await ctx.close();
});
