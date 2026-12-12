// Menu latéral : couleur du logo — magenta en thème clair, cyan en thème sombre ; tous les textes et boutons lisibles.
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
const fondu = (t, f) => { const a = t.match(/[\d.]+/g).map(Number), z = f.match(/[\d.]+/g).map(Number), al = a[3] ?? 1; return `rgb(${[0, 1, 2].map(i => a[i] * al + z[i] * (1 - al)).join(',')})`; };
const contraste = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

const CAS = [['light', 'rgb(16, 181, 176)'], ['dark', 'rgb(16, 181, 176)']];
for (const [theme, attendu] of CAS) for (const vw of [375, 1280]) test(`thème ${theme}, ${vw} px : menu ${attendu}, textes et boutons contrastés`, async () => {
  const ctx = await b.newContext({ viewport: { width: vw, height: 812 }, colorScheme: theme }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(5000);
  await p.addInitScript(() => { localStorage.setItem('mk-panier', JSON.stringify([])); });
  await p.goto(srv.url + '/afro-plus-dc');
  await p.click('#mk-mb'); await p.mouse.move(vw - 5, 806); await p.waitForTimeout(900);
  const s = await p.evaluate(() => {
    const cs = el => getComputedStyle(el);
    const m = document.getElementById('mk-menu');
    return {
      menu: cs(m).backgroundColor, html: cs(document.documentElement).backgroundColor,
      page: cs(document.querySelector('.mk-page')).backgroundColor,
      textes: [...m.querySelectorAll('.mk-menu-l, .mk-menu-t, .mk-menu-c, .mk-menu-i, .mk-menu-ft a, .mk-menu-n, .mk-menu-x, .mk-theme span')].filter(e => e.offsetParent && !e.closest('input:checked+span')).map(e => [e.className || e.tagName, cs(e).color]),
      cta: [cs(m.querySelector('.mk-menu-cta')).color, cs(m.querySelector('.mk-menu-cta')).backgroundColor],
      coche: (() => { const e = m.querySelector('.mk-theme input:checked+span'); return e && [cs(e).color, cs(e).backgroundColor]; })(),
    };
  });
  assert.equal(s.menu, attendu);
  assert.equal(s.html, attendu, 'derrière la page réduite : la même couleur');
  assert.ok(contraste(s.menu, s.page) > 1.12, `menu distinct de la page (${contraste(s.menu, s.page).toFixed(2)})`);
  for (const [n, c] of s.textes) assert.ok(contraste(fondu(c, s.menu), s.menu) >= 4.5, `${n} ${c} sur ${s.menu} : ${contraste(fondu(c, s.menu), s.menu).toFixed(2)}`);
  assert.ok(contraste(...s.cta) >= 4.5, `bouton ${s.cta}`);
  assert.ok(contraste(s.cta[1], s.menu) >= 1.3, `bouton distinct du menu ${s.cta[1]}`);
  if (s.coche) assert.ok(contraste(...s.coche) >= 4.5, `thème choisi ${s.coche}`);
  await ctx.close();
});
