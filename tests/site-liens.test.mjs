import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rendu, serveur, chromium, horsLigne } from './aide.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { valider } from '../netlify/functions/lib/site/champs.mjs';
import { construire } from '../netlify/functions/sitemap.mjs';
import { lireIndex, chargerPage } from '../netlify/functions/lib/site/contenu.mjs';

const lds = h => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const INTERDIT = /(official|partner|sponsor|presents)[^.<]{0,40}afro ?nation|afro ?nation[^.<]{0,40}(official|partner|sponsor|presents)/i;

test('/links : un seul h1 avec le nom, bio, diaporama', async () => {
  const h = await rendu('/links');
  assert.ok(h, 'page rendue');
  assert.equal((h.match(/<h1[\s>]/g) || []).length, 1);
  assert.match(h, /<h1[^>]*>Makena Entertainment<\/h1>/);
  assert.match(h, /Afrobeats &amp; Caribbean events, group trips and festival weekends\./);
  assert.ok((h.match(/class="lk-dia-ph/g) || []).length >= 2, 'photos du diaporama');
});

test('/links : destinations avec liens réels, passées absentes', async () => {
  const h = await rendu('/links');
  assert.match(h, /<li class="lk-ligne[^"]*" data-ref="portimao"/);
  assert.match(h, /href="\/portimao"/);
  assert.match(h, /More Portimão/);
  assert.doesNotMatch(h, /data-ref="punta-cana"/);
  assert.match(h, /Afro Nation week after parties/);
});

test('/links : liens externes (nouvel onglet) et réseaux', async () => {
  const h = await rendu('/links');
  assert.match(h, /<a class="lk-ext"[^>]*href="https:\/\/www\.eventbrite\.com\/o\/makena-entertainment-110594774951"[^>]*target="_blank" rel="noopener"/);
  assert.match(h, /href="https:\/\/chat\.whatsapp\.com\/BiAHKgTKzhQ3KXasjOwDRs"/);
  assert.match(h, /class="lk-soc"[\s\S]*instagram\.com\/makena_entertainment/);
  for (const ev of ['liens_ouvrir', 'liens_plus', 'liens_externe', 'liens_reseau']) assert.match(h, new RegExp(`data-lk-ev="${ev}"`));
});

test('/links : SEO — titre, JSON-LD Organization + ItemList, aucun mot interdit près d’Afro Nation', async () => {
  const h = await rendu('/links');
  assert.match(h, /<title>[^<]*Afro Nation Week Portimão after parties[^<]*<\/title>/);
  assert.doesNotMatch(h, /name="robots" content="noindex"/);
  const l = lds(h);
  const org = l.find(o => o['@type'] === 'Organization');
  assert.ok(org && org.sameAs.some(u => /instagram\.com/.test(u)), 'Organization + sameAs');
  const liste = l.find(o => o['@type'] === 'ItemList');
  assert.ok(liste, 'ItemList');
  assert.ok(liste.itemListElement.some(x => x.url === 'https://makenaevents.com/portimao'));
  assert.doesNotMatch(h.replace(/<script[\s\S]*?<\/script>/g, ''), INTERDIT);
  assert.doesNotMatch(JSON.stringify(l), INTERDIT);
});

test('/links : dans le sitemap', async () => {
  assert.match(construire(await lireIndex(async () => null)), /<loc>https:\/\/makenaevents\.com\/links<\/loc>/);
});

test('schéma : tout facultatif sauf le nom ; lien javascript: refusé', () => {
  const m = MODELES.liens;
  assert.ok(m, 'modèle enregistré');
  for (const cle of ['haut', 'textes', 'destinations', 'annonces', 'externes', 'reseaux', 'seo_titre', 'indexer']) assert.ok(m.schema.some(c => c.cle === cle), cle);
  const ok = valider(m.schema, { haut: { nom: 'Makena' } });
  assert.deepEqual(ok.erreurs.filter(e => !/^seo_/.test(e.champ)), []);
  const r = valider(m.schema, { haut: { nom: 'Makena' }, externes: [{ nom: 'X', url: 'javascript:alert(1)', visible: true, valide: true }] });
  assert.ok(r.erreurs.some(e => /externes/.test(e.champ)));
});

test('base en panne : page rendue depuis le défaut du dépôt', async () => {
  const r = await chargerPage({ chemin: '/links', lireReglage: async () => { throw new Error('panne'); } });
  assert.ok(r && r.page.modele === 'liens');
  assert.ok(r.contenu._lignes.destinations.length >= 1);
});

test('voyage sans soirées : lien direct vers sa page, pas de carte qui se retourne', async () => {
  const h = await rendu('/links');
  const li = h.match(/<li class="lk-ligne[^"]*" data-ref="jamaica"[\s\S]*?<\/li>/)[0];
  assert.match(li, /lk-ann/);
  assert.match(li, /href="\/jamaica"/);
  assert.doesNotMatch(li, /lk-bt/);
});

/* ---------- navigateur : flip, fermeture dans le vide, diaporama, mesure ---------- */
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });
const ouvrir = async (o = {}) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, ...o }); await horsLigne(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(() => { window.__ev = []; Object.defineProperty(window, 'mkMesure', { configurable: true, get: () => (n, x) => window.__ev.push([n, x]), set: () => {} }); });
  await p.goto(srv.url + '/links', { waitUntil: 'load' });
  return p;
};
const ouvertes = p => p.$$eval('.lk-ligne.retourne', l => l.map(x => x.dataset.ref));

test('carte : une seule ouverte, reste ouverte sur une soirée, se ferme dans le vide', async () => {
  const p = await ouvrir();
  /* une seule destination a des soirées dans le dépôt : une copie sert de seconde carte */
  await p.evaluate(() => { const li = document.querySelector('.lk-ligne[data-ref="portimao"]'); const c = li.cloneNode(true); c.dataset.ref = 'copie'; li.after(c); });
  await p.click('.lk-ligne[data-ref="portimao"] .lk-bt');
  await p.waitForTimeout(700);
  assert.deepEqual(await ouvertes(p), ['portimao']);
  assert.equal(await p.getAttribute('.lk-ligne[data-ref="portimao"] .lk-bt', 'aria-expanded'), 'true');
  await p.click('.lk-ligne[data-ref="copie"] .lk-bt');
  await p.waitForTimeout(700);
  assert.deepEqual(await ouvertes(p), ['copie']);
  await p.click('.lk-ligne[data-ref="copie"] .lk-dos-h');
  await p.waitForTimeout(300);
  assert.deepEqual(await ouvertes(p), ['copie']);
  await p.click('h1');
  await p.waitForTimeout(700);
  assert.deepEqual(await ouvertes(p), []);
  assert.deepEqual(p.errs, []);
});

test('mouvement réduit : pas de rotation, la carte s’ouvre quand même', async () => {
  const p = await ouvrir({ reducedMotion: 'reduce' });
  await p.click('.lk-ligne[data-ref="portimao"] .lk-bt');
  const rot = await p.evaluate(() => document.getAnimations().some(a => JSON.stringify(a.effect?.getKeyframes?.() || []).includes('rotateY')));
  assert.equal(rot, false);
  await p.waitForTimeout(300);
  assert.deepEqual(await ouvertes(p), ['portimao']);
});

test('pas de débordement à 375 et 1280 px', async () => {
  for (const width of [375, 1280]) {
    const p = await ouvrir({ viewport: { width, height: 900 } });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px`);
  }
});

test('diaporama : la photo suivante apparaît', async () => {
  const p = await ouvrir();
  await p.evaluate(() => { document.querySelector('.lk-dia').dataset.duree = '2'; window.dispatchEvent(new Event('lk-dia')); });
  await p.waitForTimeout(2600);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('.lk-dia-ph')].findIndex(x => x.classList.contains('on'))), 1);
});

test('mesure : ouvrir, soirée/plus, externe, réseau', async () => {
  const p = await ouvrir();
  await p.evaluate(() => document.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); }, true));
  await p.click('.lk-ligne[data-ref="portimao"] .lk-bt');
  await p.waitForTimeout(700);
  await p.click('.lk-ligne[data-ref="portimao"] .lk-plus');
  await p.click('.lk-ext >> nth=0');
  await p.click('.lk-soc a >> nth=0');
  const ev = await p.evaluate(() => window.__ev);
  assert.deepEqual(ev.map(x => x[0]), ['liens_ouvrir', 'liens_plus', 'liens_externe', 'liens_reseau']);
  assert.deepEqual(ev[0][1], { s: 'portimao' });
});

test('/links : page isolée — ni en-tête, ni menu, ni pied, titres simples ; les autres pages les gardent', async () => {
  const h = await rendu('/links');
  assert.ok(!/id="mk-top"|id="mk-menu"|<footer/.test(h), 'aucun habillage du site');
  assert.ok(!/mk-tt-h/.test(h), 'titres de section sans le style « affiche »');
  assert.match(h, /<a class="lk-logo-l" href="\/" aria-label="[^"]*home[^"]*">/, 'le logo ramène au site');
  const autre = await rendu('/portimao');
  assert.match(autre, /id="mk-top"/); assert.match(autre, /<footer/);
});

test('/links : petits titres de section, et réseaux accessibles au-dessus du bandeau cookies', async () => {
  const p = await ouvrir();
  assert.equal(await p.$eval('.lk-h', x => getComputedStyle(x).fontSize), '12px');
  await p.waitForSelector('#mk-cookies:not([hidden])');
  await p.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await p.waitForTimeout(600);
  const [bas, haut] = await p.evaluate(() => [document.querySelector('.lk-soc').getBoundingClientRect().bottom, document.querySelector('#mk-cookies').getBoundingClientRect().top]);
  assert.ok(bas <= haut, `réseaux ${bas} sous le bandeau ${haut}`);
});
