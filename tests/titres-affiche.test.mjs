// Titres de section : style « Affiche » (majuscules, dernier mot en couleur) avec un autocollant d'icône sur la même ligne, sur toutes les pages.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne, rendu } from './aide.mjs';
import { affiche, iconeDuTitre } from '../netlify/functions/lib/site/titres.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const PAGES = ['/', '/afronation', '/trips', '/punta-cana', '/events/portimao-2027-welcome-party', '/afronation-portimao-faq', '/ambassador', '/sign-up', '/contact', '/afriskii'];

test('icône : choisie d’après le titre, une icône par défaut sinon', () => {
  assert.equal(iconeDuTitre('Coming up'), 'billet');
  assert.equal(iconeDuTitre('Group trips.'), 'avion');
  assert.equal(iconeDuTitre('Past events'), 'passe');
  assert.equal(iconeDuTitre('Content from past events'), 'photo');
  assert.equal(iconeDuTitre('The vibe'), 'photo');
  assert.equal(iconeDuTitre('Questions'), 'bulle');
  assert.equal(iconeDuTitre('Get on the list'), 'lettre');
  assert.equal(iconeDuTitre('Un titre sans mot connu'), 'eclat');
});

test('affiche : mot accentué en couleur, sinon le dernier mot ; attributs du titre gardés ; texte échappé intact', () => {
  const a = affiche('<section><h2 class="d h2 rv" style="margin:6px 0 14px">Coming <span class="gt it">up.</span></h2></section>');
  assert.match(a, /<div class="mk-tt rv" style="--w:7\.\d+">/);
  assert.ok(!/mk-tt-eb|<span>01<\/span>/.test(a), 'plus de numéro ni de ligne au-dessus');
  assert.match(a, /<span class="mk-tt-ic" aria-hidden="true"><svg/);
  assert.match(a, /<h2 class="d h2 mk-tt-h">Coming <em>up\.<\/em><\/h2>/);
  const c = affiche('<h2>Good times,<br><span class="it" style="color:#FFC285">on record.</span></h2><h2 class="x">Tom &amp; Jerry &lt;3</h2>');
  assert.match(c, /<h2 class="mk-tt-h">Good times, <em>on record\.<\/em><\/h2>/);
  assert.match(c, /<h2 class="x mk-tt-h">Tom &amp; Jerry <em>&lt;3<\/em><\/h2>/);
  assert.match(affiche('<h2>Questions</h2>'), /<h2 class="mk-tt-h">Questions<\/h2>/);
  assert.match(affiche('<h2>Content from past events</h2>'), /<div class="mk-tt mk-tt--l" style="--w:1\d\.\d+"><div class="mk-tt-l"><span class="mk-tt-ic"/);
  assert.equal(affiche('<h2 data-brut class="k">Petit titre</h2>'), '<h2 data-brut class="k">Petit titre</h2>');
});

test('toutes les pages : chaque titre de section du contenu est une affiche avec son autocollant', async () => {
  for (const c of PAGES) {
    const h = await rendu(c);
    const main = h.slice(h.indexOf('<main'), h.indexOf('</main>'));
    const h2 = [...main.matchAll(/<h2\b[^>]*>/g)].map(m => m[0]);
    assert.ok(h2.length >= 1, c + ' : au moins un titre');
    for (const t of h2) assert.ok(/mk-tt-h|data-brut/.test(t), `${c} : ${t}`);
  }
});

for (const [w, theme] of [[375, 'light'], [375, 'dark'], [1280, 'light']]) test(`affiches à ${w} px (${theme}) : une ligne, rien de coupé, autocollant de 40 px au plus`, async () => {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 }, colorScheme: theme }); await horsLigne(ctx);
  const p = await ctx.newPage();
  for (const c of PAGES) {
    await p.goto(srv.url + c, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
    const r = await p.evaluate(() => { const lum = c => { let m = c.match(/[\d.]+/g).map(Number); if (c.startsWith('color(srgb')) m = m.map(v => v * 255); const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
      const fond = e => { while (e) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(0, 0, 0, 0\)/.test(c)) return c; e = e.parentElement; } return 'rgb(255,255,255)'; };
      const ratio = (x, y) => { const a = lum(x), b = lum(y); return +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2); };
      return [...document.querySelectorAll('main .mk-tt')].filter(t => t.offsetParent).map(t => {
      const h = t.querySelector('.mk-tt-h'), ic = t.querySelector('.mk-tt-ic'), cs = getComputedStyle(h), q = h.getBoundingClientRect(), z = t.getBoundingClientRect();
      const rg = document.createRange(); rg.selectNodeContents(h); const txt = rg.getBoundingClientRect();
      return { t: h.textContent, lignes: Math.round(q.height / parseFloat(cs.lineHeight || cs.fontSize)), coupe: Math.round(txt.right - z.right), fs: parseFloat(cs.fontSize), maj: cs.textTransform, ic: Math.round(ic.getBoundingClientRect().width), trait: h.querySelector('em') ? ratio(getComputedStyle(h.querySelector('em')).color, fond(h)) : 9, plein: getComputedStyle(h.querySelector('em') || h).webkitTextStrokeWidth, ligne: Math.abs((ic.getBoundingClientRect().top + ic.getBoundingClientRect().bottom) / 2 - (q.top + q.bottom) / 2) < 6, eb: !!t.querySelector('.mk-tt-eb') };
    }); });
    /* accueil allégé : Coming up, Good times, Content from past events, Get on the list */
    if (c === '/') assert.ok(r.length >= 4, 'accueil : ' + r.length + ' affiches');
    for (const x of r) {
      assert.ok(x.coupe <= 1, `${c} « ${x.t} » dépasse de ${x.coupe}px`);
      assert.ok(x.lignes <= 1, `${c} « ${x.t} » sur ${x.lignes} lignes`);
      assert.ok(x.fs >= 12, `${c} « ${x.t} » ${x.fs}px`);
      assert.equal(x.maj, 'uppercase');
      assert.ok(x.trait >= 3, `${c} « ${x.t} » mot en couleur à ${x.trait}:1`); assert.equal(x.plein, '0px', 'mot plein, sans contour');
      assert.ok(x.ligne, `${c} « ${x.t} » : autocollant sur la ligne du titre`); assert.ok(!x.eb, 'ni numéro ni ligne au-dessus'); assert.ok(x.ic <= 44 && x.ic >= 30, `${c} autocollant ${x.ic}px`);
    }
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), c + ' : pas de débordement');
  }
  await ctx.close();
});
