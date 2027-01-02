// Plan du site généré depuis l'index des pages : pages publiées seulement, sans pages techniques.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sitemap, { config } from '../netlify/functions/sitemap.mjs';

const appel = lire => sitemap(new Request('https://makenaevents.com/sitemap.xml'), {}, lire);
const locs = xml => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);

test('sitemap : pages publiées du dépôt, adresses absolues, XML valide', async () => {
  const r = await appel(async () => null);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /application\/xml/);
  const xml = await r.text();
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
  const l = locs(xml);
  for (const u of ['https://makenaevents.com/', 'https://makenaevents.com/portimao', 'https://makenaevents.com/punta-cana', 'https://makenaevents.com/refunds']) assert.ok(l.includes(u), u);
  for (const u of ['/404', '/ticket', '/checkout-success']) assert.ok(!l.includes('https://makenaevents.com' + u), 'technique exclue : ' + u);
  assert.ok(!l.some(u => u.includes('/events/')), 'pages des soirées archivées : hors du plan');
  assert.equal(new Set(l).size, l.length, 'sans doublon');
});

test('sitemap : une page créée dans l’admin apparaît une fois publiée, pas en brouillon ni archivée', async () => {
  const index = [
    { id: 'accueil', modele: 'accueil', chemin: '/', statut: 'publie' },
    { id: 'lagos', modele: 'festival', chemin: '/lagos', statut: 'publie', maj: '2027-01-05T10:00:00Z' },
    { id: 'brouillon', modele: 'evenement', chemin: '/events/x', statut: 'brouillon' },
    { id: 'vieux', modele: 'evenement', chemin: '/events/y', statut: 'archive' },
    { id: 'a&b', modele: 'simple', chemin: '/a&b', statut: 'publie' },
  ];
  const xml = await (await appel(async k => (k === 'site:index' ? JSON.stringify(index) : null))).text();
  const l = locs(xml);
  assert.ok(l.includes('https://makenaevents.com/lagos'));
  assert.ok(!l.some(u => u.endsWith('/events/x') || u.endsWith('/events/y')));
  assert.ok(l.includes('https://makenaevents.com/a&amp;b'), 'échappé');
  assert.match(xml, /<loc>https:\/\/makenaevents.com\/lagos<\/loc><lastmod>2027-01-05<\/lastmod>/);
});

test('sitemap : base en panne → plan du dépôt, jamais d’erreur ; mis en cache et purgé avec le site', async () => {
  const r = await appel(async () => { throw new Error('panne'); });
  assert.equal(r.status, 200);
  assert.ok(locs(await r.text()).length > 10);
  assert.match(r.headers.get('netlify-cache-tag'), /\bsite\b/);
  assert.equal(config.path, '/sitemap.xml');
});

test('sitemap : une soirée dont la page est ouverte (landing) entre dans le plan, les autres non', async () => {
  const index = [
    { id: 'accueil', modele: 'accueil', chemin: '/', statut: 'publie' },
    { id: 'ouverte', modele: 'evenement', chemin: '/events/ouverte', statut: 'publie' },
    { id: 'fermee', modele: 'evenement', chemin: '/events/fermee', statut: 'publie' },
    { id: 'brouillon', modele: 'evenement', chemin: '/events/brouillon', statut: 'brouillon' },
  ];
  const pages = { ouverte: { nom: 'Ouverte', date: '2027-06-05', landing: true }, fermee: { nom: 'Fermée', date: '2027-06-06' }, brouillon: { nom: 'B', date: '2027-06-07', landing: true } };
  const lire = async k => {
    if (k === 'site:index') return JSON.stringify(index);
    const m = /^site:page:en:(.+)$/.exec(k);
    return m && pages[m[1]] ? JSON.stringify(pages[m[1]]) : null;
  };
  const xml = await (await appel(lire)).text();
  const l = locs(xml);
  assert.ok(l.includes('https://makenaevents.com/events/ouverte'), 'landing ouverte');
  assert.ok(!l.includes('https://makenaevents.com/events/fermee'), 'landing fermée : renvoi au programme');
  assert.ok(!l.includes('https://makenaevents.com/events/brouillon'), 'brouillon');
  assert.match(xml, /events\/ouverte<\/loc>(<lastmod>[^<]+<\/lastmod>)?<priority>0\.8<\/priority>/);
});
