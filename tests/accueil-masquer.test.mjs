// Accueil : un événement à venir peut être masqué dans l'admin ; il disparaît du site mais reste dans l'éditeur.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serveur, chromium, rendu, enVente } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

const ACCUEIL = JSON.parse(readFileSync(new URL('../donnees/pages/accueil.json', import.meta.url), 'utf8'));
const avec = evs => async k => (k === 'site:page:en:accueil' ? JSON.stringify({ ...ACCUEIL, evenements: evs(ACCUEIL.evenements) }) : enVente(k));

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('site : un événement masqué n’apparaît nulle part sur l’accueil, les autres restent', async () => {
  const html = await rendu('/', avec(l => l.map(v => v.id === 'berlin' ? { ...v, masque: true } : v)));
  assert.doesNotMatch(html, /id="ev-berlin"/);
  /* la liste des lieux des chiffres clés est saisie à part (villes déjà visitées) : elle n'est pas la liste des événements */
  assert.doesNotMatch(html.replace(/<span class="cl2">.*?<\/span><\/span>/g, ''), /Berlin/, 'ni carte, ni bandeau, ni JSON-LD');
  assert.match(html, /id="ev-london"/);
});

test('site : la pastille « prochain » ne montre pas un événement masqué', async () => {
  const html = await rendu('/', avec(l => l.map(v => v.id === 'portimao' ? { ...v, masque: true } : v)));
  assert.doesNotMatch(html, /id="ev-portimao"/);
  const nx = html.match(/<a class="nx"[^>]*>.*?<\/a>/s)?.[0] || '';
  assert.doesNotMatch(nx, /Portimão/, 'la pastille passe au suivant');
});

test('site : tous les événements masqués, l’accueil s’affiche quand même', async () => {
  const html = await rendu('/', avec(l => l.map(v => ({ ...v, masque: true }))));
  assert.match(html, /<html/);
  assert.doesNotMatch(html, /class="rowb/);
});

test('admin : « Masquer » sur un événement à venir, l’élément reste et est marqué masqué', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.goto(srv.url + '/admin#/page/accueil');
  await p.waitForSelector('[data-liste="evenements"]');
  const el = '[data-liste="evenements"] > [data-element]:nth-child(4)';
  await p.click(`${el} > summary`);
  const bt = `${el} [data-element-masquer]`;
  assert.equal((await p.textContent(bt)).trim(), 'Masquer');
  assert.equal(await p.getAttribute(bt, 'aria-pressed'), 'false');
  await p.click(bt);
  assert.equal((await p.textContent(bt)).trim(), 'Afficher');
  assert.equal(await p.getAttribute(bt, 'aria-pressed'), 'true');
  assert.match(await p.textContent(`${el} > summary`), /Masqué/);
  assert.equal(await p.$$eval('[data-liste="evenements"] > [data-element]', l => l.length), 6, 'rien n’est supprimé');
  assert.equal(await p.$(`${el} [data-chemin$=".masque"]`), null, 'pas de case en double');
  await p.click('[data-ad-action="publier"]');
  await p.waitForFunction(() => true);
  await p.waitForTimeout(300);
  const pub = p.requetes.find(r => r.corps?.action === 'publier');
  assert.ok(pub, 'publication envoyée');
  const evs = pub.corps.contenu.evenements;
  assert.equal(evs.length, 6);
  assert.equal(evs[3].masque, true);
  assert.ok(evs.filter((_, i) => i !== 3).every(v => !v.masque));
  /* afficher à nouveau */
  await p.click(bt);
  assert.equal((await p.textContent(bt)).trim(), 'Masquer');
  assert.doesNotMatch(await p.textContent(`${el} > summary`), /Masqué/);
  assert.deepEqual(p.errs, []);
});

test('admin : pas de « Masquer » sur les autres listes de l’accueil', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.goto(srv.url + '/admin#/page/accueil');
  await p.waitForSelector('[data-liste="genres"]');
  assert.equal(await p.$$eval('[data-liste="genres"] [data-element-masquer]', l => l.length), 0);
});
