// Thème sombre : suit l'appareil par défaut ; le menu permet de choisir Auto / Light / Dark (mémorisé).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const lum = c => {
  const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
};
const contraste = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const page = async (schema, vw = 375) => {
  const ctx = await b.newContext({ viewport: { width: vw, height: 812 }, colorScheme: schema }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); return p;
};
/* fond de la page : celui du body, ou celui de la page figée quand le menu est ouvert (body alors transparent) */
const fond = p => p.evaluate(() => { const c = getComputedStyle(document.body).backgroundColor; const pg = document.getElementById('mk-page');
  return c === 'rgba(0, 0, 0, 0)' && pg ? getComputedStyle(pg).backgroundColor : c; });

test('appareil en mode sombre : le site passe en sombre sans réglage', async () => {
  const p = await page('dark');
  await p.goto(srv.url + '/sign-up');
  assert.ok(lum(await fond(p)) < 0.03, 'fond sombre');
  const h1 = await p.evaluate(() => getComputedStyle(document.querySelector('h1')).color);
  assert.ok(contraste(h1, await fond(p)) >= 7, `titre lisible (${h1})`);
  assert.deepEqual(p.errs, []);
});

test('appareil en mode clair : le site reste clair', async () => {
  const p = await page('light');
  await p.goto(srv.url + '/sign-up');
  assert.ok(lum(await fond(p)) > 0.7, 'fond clair');
});

test('menu : choix Auto / Light / Dark, mémorisé après rechargement', async () => {
  const p = await page('light');
  await p.goto(srv.url + '/afro-plus-dc');
  await p.click('#mk-mb'); await p.waitForTimeout(900);
  const opts = await p.$$eval('#mk-menu .mk-theme input[type=radio]', l => l.map(i => [i.value, i.checked]));
  assert.deepEqual(opts, [['auto', true], ['light', false], ['dark', false]]);
  const r = await p.$eval('#mk-menu .mk-theme label', l => l.getBoundingClientRect().height);
  assert.ok(r >= 44, `cible ${r}px`);
  await p.click('#mk-menu .mk-theme label:has(input[value=dark])');
  await p.waitForTimeout(100);
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark');
  assert.ok(lum(await fond(p)) < 0.03, 'sombre immédiatement');
  await p.reload();
  assert.ok(lum(await fond(p)) < 0.03, 'toujours sombre après rechargement');
  await p.click('#mk-mb'); await p.waitForTimeout(900);
  assert.equal(await p.$eval('#mk-menu .mk-theme input[value=dark]', i => i.checked), true);
  await p.click('#mk-menu .mk-theme label:has(input[value=auto])');
  assert.equal(await p.evaluate(() => document.documentElement.hasAttribute('data-theme')), false);
  assert.ok(lum(await fond(p)) > 0.5, 'retour au clair (appareil clair ; menu ouvert)');
});

for (const chemin of ['/', '/afro-plus-dc', '/afriskii', '/trips', '/faq', '/ambassador', '/sign-up', '/portimao']) test(`sombre ${chemin} : textes principaux et boutons lisibles`, async () => {
  const p = await page('dark');
  await p.goto(srv.url + chemin); await p.waitForTimeout(300);
  const mauvais = await p.evaluate(() => {
    const lum = c => { const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
    const ct = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const fondDe = el => { for (let n = el; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none') return null; const c = s.backgroundColor; const a = c.match(/[\d.]+/g).map(Number); if ((a[3] ?? 1) > 0.9) return c; } return getComputedStyle(document.documentElement).backgroundColor; };
    const out = [];
    for (const el of document.querySelectorAll('main h1, main h2, main h3, main p, main li, .mk-btn, footer a, footer p')) {
      if (!el.offsetParent || !el.textContent.trim() || el.closest('[aria-hidden=true]')) continue;
      const s = getComputedStyle(el); if (parseFloat(s.opacity) < 0.5) continue;
      const f = fondDe(el); if (!f) continue;
      const c = s.color, a = c.match(/[\d.]+/g).map(Number);
      const blend = `rgb(${[0, 1, 2].map(i => a[i] * (a[3] ?? 1) + f.match(/[\d.]+/g).map(Number)[i] * (1 - (a[3] ?? 1))).join(',')})`;
      const r = ct(blend, f), min = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700) ? 3 : 4.5;
      if (r < min) out.push(`${el.tagName}.${el.className} « ${el.textContent.trim().slice(0, 30)} » ${r.toFixed(2)}`);
    }
    return out.slice(0, 8);
  });
  assert.deepEqual(mauvais, []);
});

for (const vw of [320, 375, 414]) test(`menu à ${vw} px : les trois choix de thème sur une seule ligne, sans débordement`, async () => {
  const ctx = await b.newContext({ viewport: { width: vw, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/afro-plus-dc');
  await p.click('#mk-mb'); await p.waitForTimeout(900);
  const r = await p.evaluate(() => { const m = document.getElementById('mk-menu').getBoundingClientRect(); const l = [...document.querySelectorAll('#mk-menu .mk-theme label')].map(e => e.getBoundingClientRect());
    return { tops: l.map(x => Math.round(x.top)), droite: Math.max(...l.map(x => x.right)), menu: m.right, h: Math.min(...l.map(x => x.height)) }; });
  await ctx.close();
  assert.equal(new Set(r.tops).size, 1, `lignes : ${r.tops}`);
  assert.ok(r.droite <= r.menu, `déborde : ${r.droite} > ${r.menu}`);
  assert.ok(r.h >= 44, `cible ${r.h}px`);
});
