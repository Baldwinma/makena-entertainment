// Page destination épurée (2026-12-13) : plus de « Last time » ni de « More with Makena », « All » en fin de barre
// des jours, Quick answers en dernier. « Plan your week » (infos + guides fusionnés, maquette F3) masqué par défaut,
// affiché seulement quand l'admin l'active.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, serveur, horsLigne, rendu, RACINE } from './aide.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';

const PORTIMAO = JSON.parse(readFileSync(join(RACINE, 'donnees/pages/portimao.json'), 'utf8'));
let srv, srvPlan, b;
before(async () => {
  srv = await serveur();
  srvPlan = await serveur(async k => (k === 'site:page:en:portimao' ? JSON.stringify({ ...PORTIMAO, plan_actif: true }) : null));
  b = await chromium.launch();
});
after(async () => { await b.close(); srv.close(); srvPlan.close(); });
const page = async (s, o = {}) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...o }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(s.url + '/afronation', { waitUntil: 'domcontentloaded' }); return p;
};
const sections = p => p.evaluate(() => [...document.querySelectorAll('main > section[id]')].map(s => s.id));

test('destination : ni « Last time » ni « More with Makena », Quick answers en dernier', async () => {
  const p = await page(srv);
  const ids = await sections(p);
  assert.ok(!ids.includes('recap'), 'plus de bloc des anciens events');
  assert.ok(!ids.includes('more'), 'plus de More with Makena');
  assert.equal(ids.at(-1), 'faq', 'Quick answers en dernier : ' + ids.join(','));
  assert.deepEqual(ids, ['top', 'passes', 'programme', 'gal', 'avis', 'faq']);
  const html = await p.evaluate(() => document.querySelector('main').outerHTML);
  assert.ok(!html.includes('#recap'), 'aucun lien vers l’ancien bloc');
  assert.deepEqual(p.errs, []);
});

test('programme : « All » en fin de barre des jours, le premier jour choisi au départ', async () => {
  const p = await page(srv);
  await p.waitForFunction(() => !document.querySelector('#programme .fs-seg').hidden);
  const r = await p.evaluate(() => { const l = [...document.querySelectorAll('#programme .fs-seg button')]; return { der: l.at(-1).dataset.j, prem: l[0].dataset.j, actif: l[0].getAttribute('aria-pressed') }; });
  assert.equal(r.der, '', '« All » est le dernier bouton');
  assert.notEqual(r.prem, '', 'le premier bouton est un jour');
  assert.equal(r.actif, 'true');
  /* la bulle est sous le premier jour au départ */
  const ecart = () => p.evaluate(() => { const bb = document.querySelector('#programme .fs-bb').getBoundingClientRect(), a = document.querySelector('#programme .fs-seg button').getBoundingClientRect(); return Math.abs(bb.left - a.left); });
  await p.waitForFunction(() => { const bb = document.querySelector('#programme .fs-bb').getBoundingClientRect(), a = document.querySelector('#programme .fs-seg button').getBoundingClientRect(); return Math.abs(bb.left - a.left) < 2; }, null, { timeout: 3000 }).catch(() => {});
  const x = await ecart();
  assert.ok(x < 2, 'bulle sous le premier jour, écart ' + x);
  assert.deepEqual(p.errs, []);
});

test('Plan your week : masqué par défaut, activable dans l’admin', async () => {
  const champ = MODELES.festival.schema.find(c => c.cle === 'plan_actif');
  assert.ok(champ, 'interrupteur dans l’admin');
  assert.equal(champ.type, 'booleen');
  assert.ok(!champ.defaut, 'éteint par défaut');
  assert.ok(!MODELES.festival.schema.some(c => c.cle === 'autres'), 'plus de champ « Autres villes »');
  const html = await rendu('/afronation');
  for (const id of ['plan', 'know', 'guides']) assert.ok(!html.includes(`id="${id}"`), id + ' absent par défaut');
});

test('Plan your week activé (F3) : liste des infos, puis tuiles des guides, avant Quick answers', async () => {
  for (const w of [390, 1280]) {
    const p = await page(srvPlan, { viewport: { width: w, height: 900 } });
    const ids = await sections(p);
    assert.deepEqual(ids, ['top', 'passes', 'programme', 'gal', 'plan', 'avis', 'faq']);
    const r = await p.evaluate(() => {
      const s = document.getElementById('plan');
      return {
        h2: s.querySelector('h2').textContent.replace(/\s+/g, ' ').trim(),
        infos: [...s.querySelectorAll('.fs-pl li')].map(li => [!!li.querySelector('.fs-ico svg'), li.querySelector('h3').textContent.trim()]),
        kicker: s.querySelector('.fs-pk')?.textContent.trim(),
        guides: [...s.querySelectorAll('.fs-pg2 a')].map(a => [a.getAttribute('href'), a.textContent.replace(/\s+/g, ' ').trim(), Math.round(a.getBoundingClientRect().height)]),
        ancien: !!document.querySelector('#know, #guides, .fs-gl, .fs-gds'),
        ov: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    assert.match(r.h2, /Plan your week/i);
    assert.equal(r.infos.length, 6, 'les 6 infos');
    assert.ok(r.infos.every(([i]) => i), 'une icône par info');
    assert.equal(r.infos[0][1], 'June 5–13, 2027');
    assert.equal(r.kicker, 'Go deeper');
    assert.equal(r.guides.length, 4);
    for (const [h, t, haut] of r.guides) { assert.match(h, /^\/[a-z0-9-]+$/); assert.match(t, /^Guide\s*\S/i); assert.ok(haut >= 44, t + ' : ' + haut + 'px'); }
    assert.equal(r.ancien, false, 'plus d’anciens blocs séparés');
    assert.equal(r.ov, 0, w + ' : pas de débordement');
    assert.deepEqual(p.errs, []);
  }
});

test('pages « Plan your week » : plus de lien vers le bloc retiré', async () => {
  for (const g of ['/afronation-after-parties-portimao', '/pool-parties-portimao']) {
    const html = await rendu(g);
    assert.ok(!html.includes('#recap'), g);
  }
});
