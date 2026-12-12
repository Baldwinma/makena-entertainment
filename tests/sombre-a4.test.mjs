// A4 — thème sombre : bandeau du haut sombre, chiffres clés lisibles (avion, repères), couleurs vives adoucies, cartes voyages détachées.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = c => { const k = /^color\(srgb/.test(c) ? 255 : 1; const [r, g, bl] = c.replace(/^color\(srgb/, '').match(/[\d.]+/g).slice(0, 3).map(Number).map(v => lin(v * k)); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
const contraste = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const page = async (chemin, mode, w = 375) => {
  const ctx = await b.newContext({ viewport: { width: w, height: 812 }, colorScheme: mode === 'systeme' ? 'dark' : 'light', reducedMotion: 'reduce' }); await horsLigne(ctx);
  if (mode === 'choix') await ctx.addInitScript(() => localStorage.setItem('makena-theme', 'dark'));
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + chemin, { waitUntil: 'load' });
  return p;
};
/* fond réellement peint derrière un élément (premier ancêtre opaque) */
const fond = (p, sel) => p.$eval(sel, el => { let x = el, f = 'rgba(0, 0, 0, 0)'; while (x && /rgba\(.*, 0\)|transparent/.test(f)) { f = getComputedStyle(x).backgroundColor; x = x.parentElement; } return f; });

for (const mode of ['systeme', 'choix']) {
  test(`sombre (${mode}) : le compte à rebours du haut est une carte sombre au texte clair`, async () => {
    const p = await page('/', mode);
    const f = await fond(p, '.hero .nx');
    assert.ok(lum(f) < 0.06, `fond ${f}`);
    const t = await p.$eval('.hero .nx .nm b', el => getComputedStyle(el).color);
    assert.ok(contraste(t, f) >= 7, `texte ${t} sur ${f}`);
    assert.deepEqual(p.errs, []);
  });

  test(`sombre (${mode}) : chiffres clés — fond et rose adoucis, avion et repères visibles`, async () => {
    const p = await page('/', mode);
    await p.$eval('#rg', el => el.scrollIntoView()); await p.waitForTimeout(600);
    const arc = await p.$eval('.arc', el => getComputedStyle(el).backgroundColor);
    assert.ok(lum(arc) < 0.12, `fond des chiffres trop vif : ${arc}`);
    const c1 = await p.$eval('.rc.c1', el => getComputedStyle(el).backgroundColor);
    assert.ok(lum(c1) < 0.2, `carte rose trop vive : ${c1}`);
    const c4 = await fond(p, '.rc.c4'), trajet = await p.$eval('#ac-fp', el => getComputedStyle(el).stroke);
    assert.ok(contraste(trajet, c4) >= 3, `trajectoire ${trajet} sur ${c4}`);
    const c3 = await fond(p, '.rc.c3');
    for (const c of await p.$$eval('.rc.c3 .pin u', l => l.map(u => getComputedStyle(u).backgroundColor))) assert.ok(contraste(c, c3) >= 2.5, `repère ${c} sur ${c3}`);
    const acc = await p.$eval('.arc h2 em', el => getComputedStyle(el).color);
    assert.ok(contraste(acc, arc) >= 3, `accent du titre ${acc} sur ${arc}`);
  });

  test(`sombre (${mode}) : bloc communauté rose adouci, cartes voyages détachées du fond`, async () => {
    const p = await page('/', mode);
    const abx = await p.$eval('.abx', el => getComputedStyle(el).backgroundColor);
    assert.ok(lum(abx) < 0.2, `bloc rose trop vif : ${abx}`);
    const vague = await p.$eval('.ab>.sep path', el => getComputedStyle(el).fill);
    assert.equal(vague, abx, 'la vague au-dessus du bloc a la même couleur que le bloc');
    const pm = await p.$eval('.cal .pm', el => { const s = getComputedStyle(el); return { f: s.backgroundColor, b: s.borderTopWidth, bc: s.borderTopColor }; });
    const page_ = await fond(p, '.cal');
    assert.ok(contraste(pm.f, page_) >= 1.25, `carte ${pm.f} sur ${page_}`);
    assert.ok(parseFloat(pm.b) >= 1 && contraste(pm.bc, pm.f) >= 1.6, `bordure ${pm.b} ${pm.bc}`);
  });
}

test('clair : le fond des chiffres clés et le bloc rose ne changent pas', async () => {
  const p = await page('/', 'clair');
  assert.equal(await p.$eval('.arc', el => getComputedStyle(el).backgroundColor), 'rgb(6, 113, 127)');
  assert.equal(await p.$eval('.abx', el => getComputedStyle(el).backgroundColor), 'rgb(255, 46, 147)');
});

for (const mode of ['systeme', 'choix']) test(`sombre (${mode}) : plaque or du golden tier franche (bordure or, nom et prix dorés)`, async () => {
  const p = await page('/afronation', mode);
  const r = await p.$eval('.pk-or', c => { const s = getComputedStyle(c), t = document.createElement('i'); t.style.color = s.getPropertyValue('--pk-bc'); c.append(t); const bc = getComputedStyle(t).color; t.remove(); return { bc, bw: parseFloat(s.getPropertyValue('--pk-bw')), nm: getComputedStyle(c.querySelector('.pk-nm')).color, px: getComputedStyle(c.querySelector('.pk-px b')).color }; });
  const or = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return r > 180 && g > 140 && b < 120 && r - b > 100; };
  assert.ok(r.bw >= 2 && or(r.bc), `bordure ${r.bw} ${r.bc}`);
  assert.ok(or(r.nm), `nom ${r.nm}`); assert.ok(or(r.px), `prix ${r.px}`);
});

for (const mode of ['systeme', 'choix']) test(`sombre (${mode}) : carte des dates de la destination sombre, accents cyan, bordure fine`, async () => {
  const p = await page('/afronation', mode);
  const r = await p.$eval('.fs-bp', el => { const s = getComputedStyle(el); return { f: s.backgroundColor, t: s.color, bw: parseFloat(s.borderTopWidth) }; });
  assert.ok(lum(r.f) < 0.05, `fond ${r.f}`);
  assert.ok(contraste(r.t, r.f) >= 7, `texte ${r.t}`);
  assert.ok(r.bw >= 1, 'bordure');
});

test('sombre : les encoches de la carte des dates suivent la bordure (pas de points noirs)', async () => {
  const p = await page('/afronation', 'choix');
  const r = await p.$eval('.fs-bp', el => { const c = getComputedStyle(el), a = getComputedStyle(el, '::before'), b = getComputedStyle(el, '::after'); return { carte: c.borderTopColor, bw: parseFloat(c.borderTopWidth), ga: a.borderRightColor, gw: parseFloat(a.borderRightWidth), gl: parseFloat(a.left), da: b.borderLeftColor, dr: parseFloat(b.right) }; });
  assert.equal(r.ga, r.carte, 'bord de l’encoche gauche'); assert.equal(r.da, r.carte, 'bord de l’encoche droite');
  assert.ok(r.gw >= 1, 'encoche bordée');
  assert.equal(r.gl, -r.bw, 'encoche gauche posée sur la bordure'); assert.equal(r.dr, -r.bw, 'encoche droite posée sur la bordure');
});
