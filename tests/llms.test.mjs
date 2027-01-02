// /llms.txt : résumé du site pour les assistants IA, généré depuis les pages publiées (titre, description SEO).
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import llms, { config } from '../netlify/functions/llms.mjs';

const appel = lire => llms(new Request('https://makenaevents.com/llms.txt'), {}, lire);

test('llms.txt : servi à /llms.txt en texte brut, exclu du moteur de pages', async () => {
  assert.equal(config.path, '/llms.txt');
  const { config: page } = await import('../netlify/functions/page.mjs');
  assert.ok(page.excludedPath.includes('/llms.txt'));
  const r = await appel(async () => null);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^text\/plain; charset=utf-8/);
});

test('llms.txt : format llmstxt.org — titre, résumé de l’accueil, sections de liens absolus', async () => {
  const txt = await (await appel(async () => null)).text();
  const lignes = txt.split('\n');
  assert.equal(lignes[0], '# Makena Entertainment');
  assert.match(txt, /^> Afrobeats & Caribbean parties by Makena: 13 parties in Portimão/m);
  for (const s of ['## Destinations', '## Group trips', '## Guides', '## Join and contact', '## Optional']) assert.ok(lignes.includes(s), s);
  assert.match(txt, /^- \[Portimão\]\(https:\/\/makenaevents\.com\/portimao\): .+/m);
  assert.match(txt, /^- \[[^\]]+\]\(https:\/\/makenaevents\.com\/trips\)/m);
  assert.match(txt, /^- \[[^\]]+\]\(https:\/\/makenaevents\.com\/refunds\)/m);
  assert.ok(txt.indexOf('## Optional') > txt.indexOf('## Destinations'), 'Optional en dernier');
});

test('llms.txt : sans pages techniques, soirées archivées, 404 ni doublons', async () => {
  const txt = await (await appel(async () => null)).text();
  const urls = [...txt.matchAll(/\]\((https:[^)]+)\)/g)].map(m => m[1]);
  for (const u of ['/404', '/ticket', '/checkout-success', '/groupe']) assert.ok(!urls.includes('https://makenaevents.com' + u), u);
  assert.ok(!urls.some(u => u.includes('/events/')));
  assert.ok(!urls.includes('https://makenaevents.com/'), 'accueil = en-tête, pas un lien');
  assert.equal(new Set(urls).size, urls.length);
});

test('llms.txt : suit l’admin — page publiée ajoutée, brouillon et noindex absents, description modifiée reprise', async () => {
  const index = [
    { id: 'accueil', modele: 'accueil', chemin: '/', statut: 'publie' },
    { id: 'portimao', modele: 'festival', chemin: '/portimao', titre: 'Portimão', statut: 'publie' },
    { id: 'lagos', modele: 'festival', chemin: '/lagos', titre: 'Lagos [2027]', statut: 'publie' },
    { id: 'cache', modele: 'simple', chemin: '/cache', titre: 'Cachée', statut: 'publie', noindex: true },
    { id: 'brouillon', modele: 'festival', chemin: '/b', titre: 'B', statut: 'brouillon' },
  ];
  const lire = async k => {
    if (k === 'site:index') return JSON.stringify(index);
    if (k === 'site:page:en:lagos') return JSON.stringify({ seo_description: 'Lagos week.\nBoat parties.' });
    return null;
  };
  const r = await appel(lire);
  const txt = await r.text();
  assert.match(txt, /^- \[Lagos \\\[2027\\\]\]\(https:\/\/makenaevents\.com\/lagos\): Lagos week\. Boat parties\.$/m);
  assert.ok(!txt.includes('/cache') && !txt.includes('(https://makenaevents.com/b)'));
  assert.ok(!txt.includes('## Guides'), 'section vide omise');
  assert.match(r.headers.get('netlify-cache-tag'), /(^|,)site(,|$)/);
  assert.match(r.headers.get('netlify-cache-tag'), /(^|,)page-lagos(,|$)/);
});
