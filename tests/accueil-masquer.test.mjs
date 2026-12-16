// Accueil : un événement à venir peut être masqué dans l'admin ; il disparaît du site mais reste dans l'éditeur.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serveur, chromium, rendu, enVente } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';

const ACCUEIL = JSON.parse(readFileSync(new URL('../donnees/pages/accueil.json', import.meta.url), 'utf8'));
const avec = evs => async k => (k === 'site:page:en:accueil' ? JSON.stringify({ ...ACCUEIL, evenements: evs(ACCUEIL.evenements) }) : enVente(k));
/* une destination se masque de l'accueil depuis sa page (Carte de l'accueil → masquer) */
const page = id => JSON.parse(readFileSync(new URL(`../donnees/pages/${id}.json`, import.meta.url), 'utf8'));
const masquees = (ids, evs = l => l) => async k => {
  const id = k.startsWith('site:page:en:') && k.slice(13);
  if (id && ids.includes(id)) { const d = page(id); return JSON.stringify({ ...d, carte: { ...d.carte, masquer: true } }); }
  return avec(evs)(k);
};

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('site : un événement masqué n’apparaît nulle part sur l’accueil, les autres restent', async () => {
  const html = await rendu('/', avec(l => l.map(v => v.id === 'berlin' ? { ...v, masque: true } : v)));
  assert.doesNotMatch(html, /id="ev-berlin"/);
  /* la liste des lieux des chiffres clés est saisie à part (villes déjà visitées) : elle n'est pas la liste des événements */
  assert.doesNotMatch(html.replace(/<span class="cl2">.*?<\/span><\/span>/g, '').replace(/<button class="rc c3"[^>]*>/, ''), /Berlin/, 'ni carte, ni bandeau, ni JSON-LD');
  assert.match(html, /id="ev-london"/);
});

test('site : la pastille « prochain » ne montre pas un événement masqué', async () => {
  const html = await rendu('/', masquees(['portimao']));
  assert.doesNotMatch(html, /id="ev-portimao"/);
  const nx = html.match(/<a class="nx"[^>]*>.*?<\/a>/s)?.[0] || '';
  assert.doesNotMatch(nx, /Portimão/, 'la pastille passe au suivant');
});

test('site : tous les événements masqués, l’accueil s’affiche quand même', async () => {
  const html = await rendu('/', masquees(['portimao', 'paris', 'dc'], l => l.map(v => ({ ...v, masque: true }))));
  assert.match(html, /<html/);
  assert.doesNotMatch(html, /class="rowb/);
});

test('admin : « Masquer » sur un événement à venir, l’élément reste et est marqué masqué', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.goto(srv.url + '/admin#/page/accueil');
  await p.waitForSelector('[data-liste="evenements"]');
  const el = '[data-liste="evenements"] > [data-element]:nth-child(2)';
  /* 3 annonces : liste courte, éléments ouverts (fieldset + légende) */
  const bt = `${el} [data-element-masquer]`;
  assert.equal((await p.textContent(bt)).trim(), 'Masquer');
  assert.equal(await p.getAttribute(bt, 'aria-pressed'), 'false');
  await p.click(bt);
  assert.equal((await p.textContent(bt)).trim(), 'Afficher');
  assert.equal(await p.getAttribute(bt, 'aria-pressed'), 'true');
  assert.match(await p.textContent(`${el} > legend`), /Masqué/);
  assert.equal(await p.$$eval('[data-liste="evenements"] > [data-element]', l => l.length), 3, 'rien n’est supprimé');
  assert.equal(await p.$(`${el} [data-chemin$=".masque"]`), null, 'pas de case en double');
  await p.click('[data-ad-action="publier"]');
  await p.waitForFunction(() => true);
  await p.waitForTimeout(300);
  const pub = p.requetes.find(r => r.corps?.action === 'publier');
  assert.ok(pub, 'publication envoyée');
  const evs = pub.corps.contenu.evenements;
  assert.equal(evs.length, 3);
  assert.equal(evs[1].masque, true);
  assert.ok(evs.filter((_, i) => i !== 1).every(v => !v.masque));
  /* afficher à nouveau */
  await p.click(bt);
  assert.equal((await p.textContent(bt)).trim(), 'Masquer');
  assert.doesNotMatch(await p.textContent(`${el} > legend`), /Masqué/);
  assert.deepEqual(p.errs, []);
});

test('admin : pas de « Masquer » sur les autres listes de l’accueil', async () => {
  const p = await ouvrirAdmin(b, srv);
  await p.goto(srv.url + '/admin#/page/accueil');
  await p.waitForSelector('[data-liste="genres"]');
  assert.equal(await p.$$eval('[data-liste="genres"] [data-element-masquer]', l => l.length), 0);
});
