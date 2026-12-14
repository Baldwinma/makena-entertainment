// Release épuisée : ruban rouge SOLD OUT en biais sur la release (maquette 1 choisie), prix barré.
// Programme (.fs-rl), page événement (.ev-rl) et phases des pass (.pk-ph).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const ruban = (p, sel) => p.evaluate(s => {
  const li = document.querySelector(s); li.hidden = false; li.className = 'done';
  const sm = li.querySelector('small'); if (sm) sm.textContent = 'Sold out'; else li.dataset.so = 'Sold out';
  const el = sm || li, cs = getComputedStyle(el, sm ? null : '::after'), lic = getComputedStyle(li);
  const rgb = cs.backgroundColor.match(/\d+/g).map(Number);
  return { texte: sm ? sm.textContent : cs.content, pos: cs.position, transform: cs.transform, rouge: rgb[0] > 150 && rgb[1] < 90 && rgb[2] < 110,
    blanc: cs.color, upper: cs.textTransform, clip: lic.overflow, barre: getComputedStyle(li.querySelector('b')).textDecorationLine, op: lic.opacity };
}, sel);

for (const [nom, url, sel] of [['programme', '/afronation', '#programme .fs-rl li'], ['phases des pass', '/afronation', '#passes .pk-ph li:not(.pk-mtc)'], ['page événement', '/events/portimao-2027-all-white-night', '.ev-rl li']]) {
  for (const th of ['light', 'dark']) test(`${nom} (${th}) : release épuisée = ruban rouge en biais, prix barré`, async () => {
    const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, colorScheme: th }); await horsLigne(ctx);
    const p = await ctx.newPage(); await p.goto(srv.url + url, { waitUntil: 'load' });
    const r = await ruban(p, sel);
    assert.match(r.texte, /sold out/i);
    assert.equal(r.pos, 'absolute');
    assert.notEqual(r.transform, 'none', 'en biais');
    assert.ok(r.rouge, 'rouge');
    assert.equal(r.blanc, 'rgb(255, 255, 255)');
    assert.equal(r.upper, 'uppercase');
    assert.equal(r.clip, 'hidden');
    assert.equal(r.barre, 'line-through');
    assert.equal(r.op, '1', 'le ruban reste vif : seul le contenu pâlit');
    await ctx.close();
  });
}
