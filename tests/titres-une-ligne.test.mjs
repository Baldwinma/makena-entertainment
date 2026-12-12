// Typographie : un titre (et un nom d'événement) tient sur une seule ligne, sans déborder, à une taille raisonnable.
// Les retours à la ligne voulus (<br>, ou data-lignes="n" pour un slogan en n lignes) restent permis : chaque morceau tient alors sur une ligne.
// La taille contrôlée est la plus grande du texte du titre (un <span> agrandi compte).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serveur, horsLigne } from './aide.mjs';

const PAGES = ['/', '/afro-plus-dc', '/afronation', '/events/dc-all-white-boat-party', '/events/portimao-soca-reggaeton-kompa', '/events/portimao-2027-soca-dancehall-kompa-reggaeton',
  '/afriskii-snow-escape', '/trips', '/jamaica', '/afronation-portimao-faq', '/afronation-after-parties-portimao',
  '/sign-up', '/ambassador', '/terms', '/404-x'];
/* Taille maximale par niveau : [téléphone 375 px, ordinateur 1280 px] */
const MAX = { H1: [40, 64], H2: [32, 48], H3: [24, 28], H4: [20, 22] };
const SEL = 'h1,h2,h3,h4,[data-1l]';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

async function mesurer(largeur) {
  const ctx = await b.newContext({ viewport: { width: largeur, height: 800 } }); await horsLigne(ctx);
  const pb = [];
  for (const chemin of PAGES) {
    const p = await ctx.newPage();
    await p.goto(srv.url + chemin, { waitUntil: 'load' });
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150);
    const r = await p.evaluate(SEL => [...document.querySelectorAll(SEL)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden],[aria-hidden=true]')).map(e => {
      let grand = 0;
      /* lignes comptées sur le texte seul (pas sur les boîtes des liens, dont le rembourrage décale le haut) */
      const fs0 = parseFloat(getComputedStyle(e).fontSize);
      const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), tops = [];
      for (let n; (n = tw.nextNode());) { if (!n.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(n);
        const t = parseFloat(getComputedStyle(n.parentElement).fontSize); if (t > grand) grand = t;
        for (const x of rg.getClientRects()) if (x.width > 1 && x.height > 0) tops.push(x.top + x.height / 2); }
      tops.sort((a, c) => a - c); const fs = grand || fs0;
      let lignes = tops.length ? 1 : 0; for (let i = 1; i < tops.length; i++) if (tops[i] - tops[i - 1] > fs * .6) lignes++;
      return { tag: e.matches('[data-1l]') && !/^H\d$/.test(e.tagName) ? 'NOM' : e.tagName, fs, lignes, voulues: +e.dataset.lignes || e.querySelectorAll('br').length + 1, deborde: e.scrollWidth - e.clientWidth, txt: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) };
    }), SEL);
    for (const x of r) {
      const ou = `${largeur} ${chemin} ${x.tag} «${x.txt}»`;
      if (x.lignes > x.voulues) pb.push(`${ou} sur ${x.lignes} lignes`);
      if (x.deborde > 1) pb.push(`${ou} déborde de ${x.deborde}px`);
      if (x.fs < 12) pb.push(`${ou} ${x.fs}px < 12`);
      const max = MAX[x.tag]?.[largeur < 768 ? 0 : 1];
      if (max && x.fs > max + .5) pb.push(`${ou} ${Math.round(x.fs)}px > ${max}`);
    }
    await p.close();
  }
  await ctx.close();
  return pb;
}

for (const largeur of [375, 1280]) {
  test(`titres sur une seule ligne, sans débordement, tailles plafonnées (${largeur} px)`, { timeout: 120000 }, async () => {
    const pb = await mesurer(largeur);
    assert.deepEqual(pb, []);
  });
}
