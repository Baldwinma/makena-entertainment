// Détails de référencement relevés par l'audit du site public.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendrePage } from '../netlify/functions/lib/site/rendu.mjs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { completer } from '../netlify/functions/lib/site/champs.mjs';

const commun = () => completer(MODELES.commun.schema, DEFAUTS.commun);
const ld = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const soiree = over => rendrePage({ id: 'e', modele: 'evenement', chemin: '/events/e' }, completer(MODELES.evenement.schema, { ...DEFAUTS['dc-welcome-party'], ...over }), { commun: commun() });

test('soirée qui finit après minuit : endDate le lendemain', () => {
  const ev = ld(soiree({ date: '2026-09-03', debut: '23:00', fin: '03:30' })).find(o => o['@type'] === 'Event');
  assert.equal(ev.endDate, '2026-09-04T03:30');
});

test('soirée de jour : endDate le même jour ; sans heure de fin, pas de endDate', () => {
  assert.equal(ld(soiree({ date: '2026-09-03', debut: '14:00', fin: '20:00' })).find(o => o['@type'] === 'Event').endDate, '2026-09-03T20:00');
  assert.equal(ld(soiree({ fin: '' })).find(o => o['@type'] === 'Event').endDate, undefined);
});

test('page non indexée (404) : ni canonical ni og:url', () => {
  const html = rendrePage({ id: 'p', modele: 'simple', chemin: '/404' }, completer(MODELES.simple.schema, { titre: 'Lost', indexer: false }), { commun: commun() });
  assert.ok(html.includes('noindex'));
  assert.ok(!html.includes('rel="canonical"'));
  assert.ok(!html.includes('og:url'));
});

test('ville finissant par un point : pas de double point', () => {
  const d = completer(MODELES.festival.schema, { ...DEFAUTS.dc, ville: 'Washington D.C.' });
  const html = rendrePage({ id: 'dc', modele: 'festival', chemin: '/x' }, d, { commun: commun() });
  assert.ok(!/D\.C\.(<[^>]+>)*\./.test(html.replace(/\s+/g, ' ').match(/fs-h2[^<]*>[\s\S]*?<\/h2>/)[0]));
});

test('image de partage par page (champ Google) : utilisée et déclarée 1200×630', () => {
  const html = rendrePage({ id: 's', modele: 'simple', chemin: '/press' }, completer(MODELES.simple.schema, { titre: 'Press', seo_image: '/images/partage-portimao.jpg' }), { commun: commun() });
  assert.match(html, /property="og:image" content="https:\/\/makenaevents\.com\/images\/partage-portimao\.jpg"/);
  assert.match(html, /og:image:width" content="1200"/);
});

test('photo d’une soirée en image de partage : pas de taille 1200×630 annoncée à tort', () => {
  const html = soiree({ photo: '/images/accueil/boat.webp' });
  assert.match(html, /property="og:image" content="https:\/\/makenaevents\.com\/images\/accueil\/boat\.webp"/);
  assert.doesNotMatch(html, /og:image:width/);
});

test('le champ « Image de partage » est proposé dans les champs Google de chaque page', () => {
  for (const m of ['simple', 'evenement', 'festival', 'voyage', 'guide']) assert.ok(MODELES[m].schema.some(c => c.cle === 'seo_image' && c.type === 'image'), m);
});

test('soirée : ville et région Google modifiables (ex. Beltsville, MD) sans changer la ville affichée', () => {
  const ev = ld(soiree({ ville_google: 'Beltsville', region: 'MD' })).find(o => o['@type'] === 'Event');
  assert.equal(ev.location.address.addressLocality, 'Beltsville');
  assert.equal(ev.location.address.addressRegion, 'MD');
  const defaut = ld(soiree({})).find(o => o['@type'] === 'Event');
  assert.equal(defaut.location.address.addressLocality, DEFAUTS['dc-welcome-party'].ville);
});

test('balise de vérification du profil d’entreprise (référencement ChatGPT) dans le <head> de l’accueil', () => {
  const html = rendrePage({ id: 'accueil', modele: 'accueil', chemin: '/' }, completer(MODELES.accueil.schema, DEFAUTS.accueil), { commun: commun() });
  const tete = html.split('</head>')[0];
  assert.match(tete, /<meta name="business-profile-verification" content="BuaBKWuUTDFFqgwpEjYEjrciFgAwYoEppPl4tmQkqNI">/);
});

test('JSON-LD Event : la description Google remplace l\'accroche quand elle existe', () => {
  const ev = o => ld(soiree(o)).find(x => x['@type'] === 'Event');
  assert.equal(ev({ accroche: 'Accroche.', seo_description: 'A Makena night party during Afro Nation week.' }).description, 'A Makena night party during Afro Nation week.');
  assert.equal(ev({ accroche: 'Accroche.', seo_description: '' }).description, 'Accroche.');
});
