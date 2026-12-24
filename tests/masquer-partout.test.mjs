// « Masquer » sur tous les grands éléments de liste (2 champs ou plus), sur toutes les pages :
// l'élément reste dans l'admin et disparaît du site. Les répertoires (lieux, artistes, médiathèque) ne se masquent pas.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serveur, chromium, rendu, enVente } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { valider, masquable } from '../netlify/functions/lib/site/champs.mjs';

const json = id => JSON.parse(readFileSync(new URL(`../donnees/pages/${id}.json`, import.meta.url), 'utf8'));
const INDEX = json('index');

/* masque chaque élément de chaque liste masquable, à toute profondeur */
function toutMasquer(sch, o) {
  if (!o || typeof o !== 'object') return o;
  const r = { ...o };
  for (const c of sch) {
    const v = o[c.cle];
    if (c.type === 'groupe' && v) r[c.cle] = toutMasquer(c.champs, v);
    if (c.type === 'liste' && Array.isArray(v)) r[c.cle] = v.map(x => ({ ...toutMasquer(c.champs, x), ...(masquable(c) ? { masque: true } : {}) }));
  }
  return r;
}

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('règle : liste de 2 champs ou plus masquable, liste d’un champ et répertoires non', () => {
  const s = id => MODELES[id].schema;
  const l = (m, cle) => s(m).find(c => c.cle === cle);
  assert.equal(masquable(l('accueil', 'evenements')), true);
  assert.equal(masquable(l('festival', 'faq')), true);
  assert.equal(masquable(l('accueil', 'genres')), false, 'un seul champ');
  for (const k of ['lieux', 'artistes', 'mediatheque']) assert.equal(masquable(l('commun', k)), false, k);
});

test('validation : « masque » doit être vrai ou faux', () => {
  const sch = MODELES.festival.schema;
  const d = json('portimao');
  assert.equal(valider(sch, { ...d, faq: d.faq.map((q, i) => i ? q : { ...q, masque: true }) }).ok, true);
  const r = valider(sch, { ...d, faq: d.faq.map((q, i) => i ? q : { ...q, masque: 'oui' }) });
  assert.equal(r.ok, false); assert.match(r.erreurs[0].champ, /^faq\[0\]\.masque$/);
});

test('site : une question masquée disparaît de la page, les autres restent', async () => {
  const d = json('portimao');
  const [q0, q1] = d.faq;
  const lire = async k => (k === 'site:page:en:portimao' ? JSON.stringify({ ...d, faq: d.faq.map((q, i) => i ? q : { ...q, masque: true }) }) : enVente(k));
  const html = await rendu('/portimao', lire);
  const texte = x => String(x).replace(/[&<>"']/g, '').slice(0, 30);
  assert.ok(!html.includes(texte(q0.q)), 'question masquée absente');
  assert.ok(html.includes(texte(q1.q)), 'question suivante présente');
});

const { default: page } = await import('../netlify/functions/page.mjs');

test('site : chaque page s’affiche encore quand tous ses éléments sont masqués', async () => {
  const echecs = [];
  for (const p of INDEX.filter(p => MODELES[p.modele] && p.statut !== 'archive')) {
    let d; try { d = json(p.id); } catch { continue; }
    const lire = async k => (k === `site:page:en:${p.id}` ? JSON.stringify(toutMasquer(MODELES[p.modele].schema, d)) : enVente(k));
    try {
      const r = await page(new Request('https://makenaevents.com' + p.chemin), {}, lire);
      if (r.status >= 300 && r.status < 400) continue; /* soirée archivée : renvoi vers le programme */
      const html = await r.text();
      if (r.status !== 200 || !/<html/.test(html)) echecs.push(`${p.chemin} (${r.status})`);
    } catch (e) { echecs.push(`${p.chemin} : ${e.message}`); }
  }
  assert.deepEqual(echecs, []);
});

test('admin : « Masquer » sur les grands éléments d’une autre page (FAQ), pas sur une liste d’un champ', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.goto(srv.url + '/admin#/page/portimao');
  await p.waitForSelector('[data-liste="faq"]');
  const n = await p.$$eval('[data-liste="faq"] > [data-element]', l => l.length);
  assert.equal(await p.$$eval('[data-liste="faq"] > [data-element] > .mka-el-outils [data-element-masquer]', l => l.length), n);
  await p.click('[data-liste="faq"] > [data-element]:nth-child(1) > summary');
  await p.click('[data-liste="faq"] > [data-element]:nth-child(1) [data-element-masquer]');
  assert.match(await p.textContent('[data-liste="faq"] > [data-element]:nth-child(1) > summary'), /Masqué/);
  assert.deepEqual(p.errs, []);
  const a = await ouvrirAdmin(b, srv); /* modification en cours : nouvelle page plutôt que quitter l'éditeur */
  await a.goto(srv.url + '/admin#/page/accueil');
  await a.waitForSelector('[data-liste="genres"]');
  assert.equal(await a.$$eval('[data-liste="genres"] [data-element-masquer]', l => l.length), 0);
  const c = await ouvrirAdmin(b, srv);
  await c.goto(srv.url + '/admin#/page/commun');
  await c.waitForSelector('[data-liste="menu"]'); await c.waitForSelector('[data-liste="lieux"]', { state: 'attached' });
  assert.equal(await c.$$eval('[data-liste="lieux"] [data-element-masquer], [data-liste="artistes"] [data-element-masquer], [data-liste="mediatheque"] [data-element-masquer]', l => l.length), 0);
  assert.ok(await c.$$eval('[data-liste="menu"] > [data-element] > .mka-el-outils [data-element-masquer]', l => l.length) > 0, 'menu masquable');
  assert.deepEqual([...a.errs, ...c.errs], []);
});
