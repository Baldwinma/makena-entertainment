// Page event : date, horaire et lieu en pastilles distinctes ; la description est mise en avant à part.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';
/* Pages des soirées archivées (302) : ces tests gardent leur rendu, rouvrable par MK_SOIREES_OUVERTES=1. */
process.env.MK_SOIREES_OUVERTES = '1';
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

// Le trip a désormais une carte d'embarquement (tests/voyage-forfaits.test.mjs) ; les pastilles restent sur la page event.
const CAS = [['/events/portimao-2027-welcome-party', /Portimão/, /10 PM|22:00/]];
for (const [chemin, lieu, duree] of CAS) for (const w of [375, 1280]) test(`${chemin} à ${w} px : faits en pastilles, description mise en avant`, async () => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + chemin);
  const r = await p.evaluate(() => {
    const f = [...document.querySelectorAll('#top .fs-faits li')];
    const a = document.querySelector('#top .fs-accroche'), cs = getComputedStyle(a), page = getComputedStyle(document.querySelector('#top .fs-ht'));
    return {
      faits: f.map(li => ({ t: li.textContent.trim(), icone: !!li.querySelector('svg'), h: li.getBoundingClientRect().height })),
      desc: { taille: parseFloat(cs.fontSize), couleur: cs.color, mut: getComputedStyle(document.documentElement).getPropertyValue('--mut'), bord: parseFloat(cs.borderLeftWidth), fond: cs.backgroundColor, fondPage: page.backgroundColor },
      avant: f.length && !!(f[f.length - 1].compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING),
      ov: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  assert.ok(r.faits.length >= 2, `pastilles : ${JSON.stringify(r.faits)}`);
  assert.ok(r.faits.every(x => x.icone), 'chaque fait a son icône');
  assert.ok(r.faits.some(x => duree.test(x.t)), 'durée ou horaire');
  assert.ok(r.faits.some(x => /\d/.test(x.t)), 'date');
  assert.ok(r.avant, 'la description vient après les faits');
  assert.ok(r.desc.taille >= (chemin.startsWith('/events/') ? 15 : 17), `description lisible (${r.desc.taille})`);
  assert.ok(r.desc.bord >= 3 || r.desc.fond !== 'rgba(0, 0, 0, 0)', 'description dans un bloc distinct');
  assert.equal(r.ov, 0);
  await ctx.close();
});

test('event en vente : « Add to cart » est un vrai bouton, pastilles lisibles en sombre, pas de date ni d’horaire répétés plus bas', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 900 }, colorScheme: 'dark' }); await horsLigne(ctx);
  const p = await ctx.newPage(); await p.goto(srv.url + '/events/portimao-2027-welcome-party'); await p.waitForSelector('#tickets .ev-ajout');
  const r = await p.evaluate(() => {
    const c = document.querySelector('#tickets .ev-ajout').getBoundingClientRect(), ch = getComputedStyle(document.querySelector('.fs-chip'));
    return { h: c.height, chip: ch.color, chipFond: ch.backgroundColor, grille: document.querySelector('.ev-grille')?.textContent || '' };
  });
  assert.ok(r.h >= 44, `Add to Cart ${r.h}px`);
  assert.equal(r.chip, 'rgb(26, 20, 16)', 'texte des pastilles photo toujours sombre sur fond clair');
  assert.doesNotMatch(r.grille, /Date|Time/, 'date et horaire une seule fois (en haut)');
  await ctx.close();
});
