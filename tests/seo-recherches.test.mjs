// Textes SEO alignés sur les recherches Google réelles (Search Console, 23/12/2026).
// Accueil : les événements avant les voyages, Portimão présenté comme en vente (plus « join the list »).
// DC : les gens tapent « afro plus fest 2027 », « afroplus 2027 » : le titre reprend ces mots.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const lire = f => JSON.parse(fs.readFileSync(`donnees/pages/${f}.json`, 'utf8'));

test('accueil : Portimão en vente, Paris cité, plus de mention d\'Afriskii, longueurs Google', () => {
  const a = lire('accueil');
  assert.doesNotMatch(a.seo_description, /join the list for[^.]*Portimão/i);
  assert.match(a.seo_description, /Portimão[^.]*June 5–13, 2027/);
  assert.doesNotMatch(a.seo_titre + a.seo_description, /afriskii|ski/i);
  assert.match(a.seo_description, /Paris/);
  assert.match(a.seo_titre, /Afrobeats Parties/);
  assert.ok(a.seo_titre.length <= 60 && a.seo_description.length <= 160);
});

test('DC : le titre et la description reprennent « Afro Plus Fest » et les dates', () => {
  const d = lire('dc');
  assert.match(d.seo_titre, /^Afro Plus Fest DC 2027/);
  assert.match(d.seo_titre, /Sept 2–6/);
  assert.match(d.seo_description, /Afro Plus Fest/);
  assert.ok(d.seo_titre.length <= 60 && d.seo_description.length <= 160);
});

test('trips : la description Google ne parle plus d\'Afriskii', () => {
  const t = lire('trips');
  assert.doesNotMatch(t.seo_titre + t.seo_description, /afriskii|ski/i);
  assert.match(t.seo_description, /Jamaica/);
  assert.ok(t.seo_description.length <= 160);
});
