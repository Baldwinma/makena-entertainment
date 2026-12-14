// Titres en Unbounded : police large, donc l'interlettrage serré de l'ancienne police ferait se toucher les lettres.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('titres : lettres jamais collées (interlettrage au plus -0,03 em), jamais Unbounded sous 17 px, page sans débordement', async () => {
  for (const chemin of ['/', '/afriskii', '/afronation', '/events/portimao-2027-welcome-party', '/jamaica', '/contact', '/trips', '/afriskii-snow-escape', '/ambassador', '/sign-up']) for (const w of [375, 1280]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
    const p = await ctx.newPage(); await p.goto(srv.url + chemin); await p.evaluate(() => document.fonts.ready);
    const r = await p.evaluate(() => ({
      serres: [...new Set([...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); return /Unbounded Titres/.test(s.fontFamily.split(',')[0]) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(s.letterSpacing) / parseFloat(s.fontSize) < -0.031; }).map(e => e.tagName + '.' + String(e.className).split(' ')[0]))],
      petits: [...new Set([...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); return /Unbounded Titres/.test(s.fontFamily.split(',')[0]) && parseFloat(s.fontSize) < 17 && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); }).map(e => e.tagName + '.' + String(e.className).split(' ')[0]))],
      ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    assert.deepEqual(r.serres, [], `${chemin} ${w}`);
    assert.deepEqual(r.petits, [], `${chemin} ${w} : sous 17 px, Unbounded (affichée à 68 %) devient illisible, on garde la police du texte`); assert.equal(r.ov, 0, `${chemin} ${w}`);
    await ctx.close();
  }
});

test('titres : l’autocollant ne touche pas ce qui suit (pastilles, cartes)', async () => {
  for (const [chemin, debut] of [['/', 'Coming up'], ['/', 'Group trips'], ['/afriskii', 'Everything'], ['/trips', 'Past trips']]) for (const w of [375, 1280]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' }); await horsLigne(ctx);
    const p = await ctx.newPage(); await p.goto(srv.url + chemin);
    const ecart = await p.evaluate(d => { const t = [...document.querySelectorAll('.mk-tt')].find(x => x.textContent.trim().startsWith(d)); let n = t.nextElementSibling; while (n && !n.getBoundingClientRect().height) n = n.nextElementSibling;
      return n.getBoundingClientRect().top - t.querySelector('.mk-tt-ic').getBoundingClientRect().bottom; }, debut);
    assert.ok(ecart >= 10, `${chemin} ${debut} ${w} : ${ecart}px`);
    await ctx.close();
  }
});

test('accueil : grand titre du haut, lettres desserrées (au plus -0,02 em), toujours une ligne par phrase, sans débordement', async () => {
  for (const w of [375, 1280]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
    const p = await ctx.newPage(); await p.goto(srv.url + '/'); await p.evaluate(() => document.fonts.ready);
    const r = await p.evaluate(() => ({ l: [...document.querySelectorAll('.ac .trl .ln')].map(e => { const s = getComputedStyle(e), g = document.createRange(); g.selectNodeContents(e); return { e: parseFloat(s.letterSpacing) / parseFloat(s.fontSize), une: (t => t.length > 0 && Math.max(...t) - Math.min(...t) < parseFloat(s.fontSize) * 0.6)([...g.getClientRects()].filter(c => c.width > 1).map(c => c.top)), sort: g.getBoundingClientRect().right > e.getBoundingClientRect().right + 1 }; }), ov: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
    assert.ok(r.l.length >= 3);
    for (const x of r.l) { assert.ok(x.e >= -0.021, `${w} : ${x.e}`); assert.ok(x.une && !x.sort, `${w}`); }
    assert.equal(r.ov, 0);
    await ctx.close();
  }
});
