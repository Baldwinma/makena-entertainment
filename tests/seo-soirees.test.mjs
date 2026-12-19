// SEO : la page destination déclare chaque soirée de son programme (Event schema.org) pour les résultats « événements » de Google.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rendu } from './aide.mjs';

const lds = h => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const destination = async c => lds(await rendu(c)).find(o => o['@type'] === 'Event' && Array.isArray(o.subEvent));

test('/portimao : chaque soirée du programme est un sous-événement complet', async () => {
  const f = await destination('/portimao');
  assert.ok(f, 'Event avec subEvent');
  assert.equal(f.subEvent.length, 13);
  for (const s of f.subEvent) {
    assert.equal(s['@type'], 'Event');
    assert.ok(s.name, 'nom');
    assert.match(s.startDate, /^2027-06-\d{2}T\d{2}:\d{2}$/, s.name);
    if (s.endDate) assert.ok(s.endDate > s.startDate, `fin après début : ${s.name}`);
    assert.match(s.url, /^https:\/\/makenaevents\.com\/(portimao#soiree-[\w-]+|events\/[\w-]+)$/, s.name);
    assert.equal(s.location['@type'], 'Place');
    assert.equal(s.location.address.addressLocality, 'Portimão');
    assert.equal(s.location.address.addressCountry, 'PT');
    assert.equal(s.organizer.name, f.organizer.name);
    assert.equal(s.typicalAgeRange, '18-');
    assert.doesNotMatch(JSON.stringify(s), /afro ?nation/i, 'jamais le nom Afro Nation dans les soirées');
  }
});

test('soirée de nuit qui finit après minuit : fin le lendemain', async () => {
  const f = await destination('/portimao');
  const w = f.subEvent.find(s => s.name === 'Welcome Party');
  assert.equal(w.startDate, '2027-06-05T22:00');
  assert.equal(w.endDate, '2027-06-06T04:00');
});

test('prix : fourchette des releases du catalogue, en euros, lien vers la soirée', async () => {
  const f = await destination('/portimao');
  const avec = f.subEvent.filter(s => s.offers);
  assert.ok(avec.length > 0);
  for (const s of avec) {
    assert.equal(s.offers['@type'], 'AggregateOffer');
    assert.equal(s.offers.priceCurrency, 'EUR');
    assert.ok(Number(s.offers.lowPrice) > 0 && Number(s.offers.highPrice) >= Number(s.offers.lowPrice), s.name);
    assert.equal(s.offers.url, s.url);
  }
});

test('guide : fil d’Ariane Accueil › destination › guide, en plus de la FAQ', async () => {
  const o = lds(await rendu('/afronation-after-parties-portimao'));
  assert.ok(o.some(x => x['@type'] === 'FAQPage'));
  const b = o.find(x => x['@type'] === 'BreadcrumbList');
  assert.ok(b, 'BreadcrumbList');
  assert.deepEqual(b.itemListElement.map(i => [i.position, i.item]), [
    [1, 'https://makenaevents.com/'], [2, 'https://makenaevents.com/portimao'], [3, 'https://makenaevents.com/afronation-after-parties-portimao']]);
  assert.equal(b.itemListElement[2].name, 'After parties in Portimão');
  assert.ok(b.itemListElement[1].name);
});
