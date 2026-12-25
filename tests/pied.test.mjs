// Pied de page : plus compact, bloc « 10% OFF » (liste d'invités) activable et modifiable dans l'admin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur, horsLigne, rendu, enVente } from './aide.mjs';
import { pied, schema } from '../netlify/functions/lib/site/modeles/commun.mjs';

const C = JSON.parse(readFileSync(new URL('../donnees/pages/commun.json', import.meta.url)));
let srv, b;
/* ces mises en page sont vérifiées bloc affiché (coché dans l'admin) */
const AVEC = { ...C, liste: { ...C.liste, affiche: true } };
before(async () => { srv = await serveur(async k => (k === 'site:page:en:commun' ? JSON.stringify(AVEC) : enVente(k))); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('admin : case « Afficher le bloc 10% OFF » dans la liste d’invités', () => {
  const l = schema.find(c => c.cle === 'liste');
  const a = l.champs.find(c => c.cle === 'affiche');
  assert.ok(a && a.type === 'booleen' && a.defaut === false);
});

test('bloc 10% OFF désactivé : il disparaît, le reste du pied de page reste', () => {
  const avec = pied(AVEC), sans = pied(C);
  assert.match(avec, /id="vyglform"/);
  assert.doesNotMatch(sans, /id="vyglform"/);
  assert.match(sans, /class="vy vy-nogl"/);
  assert.match(sans, /id="vytrk"/);
});

test('10% OFF masqué par défaut sur tout le site, même si l’ancienne page commune l’avait affiché', async () => {
  const vieux = async k => (k === 'site:page:en:commun' ? JSON.stringify({ ...C, liste: { ...C.liste, actif: true } }) : enVente(k));
  for (const u of ['/', '/portimao', '/paris', '/trips', '/contact', '/sign-up', '/events/portimao-2027-welcome-party', '/afronation-portimao-faq']) {
    const h = await rendu(u, vieux);
    assert.doesNotMatch(h, /10% ?off|vyglform/i, u);
  }
});

test('bloc 10% OFF : présenté comme un bon de réduction', () => {
  assert.match(pied(AVEC), /class="vy-gl3 vy-cp"/);
});

const ouvrir = async w => {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(srv.url + '/contact', { waitUntil: 'load' }); await p.locator('#vyrc').scrollIntoViewIfNeeded(); return p;
};

test('mobile : pied de page compact (moins de 720 px, contre 794 avant), aucun débordement, cibles de 44 px', async () => {
  const p = await ouvrir(375);
  const r = await p.evaluate(() => ({ h: document.getElementById('vyrc').getBoundingClientRect().height, ov: document.documentElement.scrollWidth - innerWidth,
    petits: [...document.querySelectorAll('#vyrc a, #vyrc button')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).length }));
  assert.ok(r.h < 720, `hauteur ${r.h}`);
  assert.ok(r.ov <= 0); assert.equal(r.petits, 0);
  assert.deepEqual(p.errs, []);
});

test('PC : titre du 10% OFF en entier sur une ligne (réduit si besoin)', async () => {
  const p = await ouvrir(1280);
  const r = await p.evaluate(() => { const h = document.getElementById('vyglt'); return h.scrollWidth <= h.clientWidth + 1 && h.getClientRects().length === 1 && h.getBoundingClientRect().height < 40; });
  assert.ok(r);
});

for (const w of [375, 1280]) test(`pied de page à ${w} px : chaque élément tient sur une seule ligne, sans débordement`, async () => {
  const p = await ouvrir(w);
  const r = await p.evaluate(() => {
    const pied = document.getElementById('vyrc'), plusieurs = [];
    const marche = document.createTreeWalker(pied, NodeFilter.SHOW_TEXT);
    for (let n = marche.nextNode(); n; n = marche.nextNode()) {
      if (!n.textContent.trim() || !n.parentElement.offsetParent || n.parentElement.closest('svg')) continue;
      const g = document.createRange(); g.selectNodeContents(n);
      const hauts = new Set([...g.getClientRects()].filter(c => c.width > 1).map(c => Math.round(c.top / 4)));
      if (hauts.size > 1) plusieurs.push(n.textContent.trim().slice(0, 40));
    }
    const liens = [...pied.querySelectorAll('.vy-lg a')].map(a => Math.round(a.getBoundingClientRect().top));
    const coupes = [...pied.querySelectorAll('a, b, small, span, h2')].filter(x => x.offsetParent && x.getBoundingClientRect().right > innerWidth + 1).length;
    return { plusieurs, liens, coupes, ov: document.documentElement.scrollWidth - innerWidth };
  });
  assert.deepEqual(r.plusieurs, [], 'textes sur plusieurs lignes');
  assert.equal(new Set(r.liens).size, 1, `liens légaux sur une ligne : ${r.liens}`);
  assert.equal(r.coupes, 0); assert.ok(r.ov <= 0);
});

test('platine de DJ : socle, plateau, disque qui tourne, bras et boutons', async () => {
  const h = pied(C);
  assert.match(h, /class="vy-deck vy-platine"/);
  for (const c of ['vy-pl-s', 'vy-pl-p', 'vy-pl-b', 'vy-disc', 'vy-arm']) assert.match(h, new RegExp(c), c);
  const p = await ouvrir(375);
  const r = await p.evaluate(() => { const c = s => document.querySelector(s).getBoundingClientRect(); const s = c('.vy-pl-s'), d = c('.vy-disc svg');
    return { dans: d.left >= s.left - 1 && d.right <= s.right + 1 && d.top >= s.top - 1 && d.bottom <= s.bottom + 1, fond: getComputedStyle(document.querySelector('.vy-pl-s')).fill, pied: getComputedStyle(document.getElementById('vyrc')).backgroundColor }; });
  assert.ok(r.dans, 'le disque est posé sur le socle');
  assert.notEqual(r.fond, r.pied, 'le socle se détache du fond');
});

test('contrôleur DJ : deux plateaux, table de mixage au centre, pads de couleur', async () => {
  for (const w of [375, 1280]) {
    const p = await ouvrir(w);
    const r = await p.evaluate(() => {
      const c = s => document.querySelector(s).getBoundingClientRect(), deck = c('.vy-platine'), j = [...document.querySelectorAll('.vy-platine .vy-disc')].map(x => x.getBoundingClientRect()), k = c('#vyarm');
      const pads = [...document.querySelectorAll('.vy-platine .vy-pad')];
      return { large: deck.width, ratio: deck.width / deck.height, jogs: j.length, rond: j.every(x => Math.abs(x.width - x.height) < 1), dans: j.every(x => x.left >= deck.left && x.right <= deck.right && x.top >= deck.top && x.bottom <= deck.bottom),
        centre: j.length === 2 && k.left > j[0].right && k.right < j[1].left, pads: pads.length, couleurs: new Set(pads.map(x => getComputedStyle(x).fill)).size,
        sousJog: j.length === 2 && pads.every(x => x.getBoundingClientRect().top >= j[0].bottom - 1), ov: document.documentElement.scrollWidth - innerWidth,
        titre: (() => { const b = document.querySelector('#vynpt'); return b.scrollWidth <= b.clientWidth + 1; })() };
    });
    assert.ok(r.large <= (w < 900 ? 132 : 176), `contrôleur discret (${r.large}px)`);
    assert.ok(r.ratio > 1.6, `contrôleur plus large que haut (${r.ratio})`);
    assert.equal(r.jogs, 2); assert.ok(r.rond && r.dans, 'plateaux ronds, dans le contrôleur');
    assert.ok(r.centre, 'le bouton central est entre les deux plateaux');
    assert.equal(r.pads, 16); assert.ok(r.couleurs >= 6, `pads de couleur (${r.couleurs})`); assert.ok(r.sousJog, 'pads sous les plateaux');
    assert.ok(r.ov <= 0); assert.ok(r.titre, 'titre « Events » entier');
  }
});

test('réseaux : logos aux couleurs des plateformes, TikTok ajouté avec son lien', async () => {
  const h = pied(C);
  assert.match(h, /href="https:\/\/tiktok\.com\/@makena_entertainment"[^>]*data-s="tiktok"/);
  assert.ok(schema.find(c => c.cle === 'reseaux').champs.some(c => c.cle === 'tiktok' && c.defaut === 'https://tiktok.com/@makena_entertainment'));
  const p = await ouvrir(375);
  const r = await p.$$eval('.vy-soc a', l => l.map(a => ({ s: a.dataset.s, fond: getComputedStyle(a).backgroundColor + getComputedStyle(a).backgroundImage, h: a.getBoundingClientRect().height, nom: a.getAttribute('aria-label') })));
  assert.deepEqual(r.map(x => x.s), ['instagram', 'tiktok', 'whatsapp', 'eventbrite']);
  assert.equal(new Set(r.map(x => x.fond)).size, 4, 'une couleur par plateforme');
  assert.match(r[2].fond, /rgb\(37, 211, 102\)/); assert.match(r[3].fond, /rgb\(240, 85, 55\)/); assert.match(r[0].fond, /gradient/);
  assert.ok(r.every(x => x.h >= 44 && x.nom));
});
