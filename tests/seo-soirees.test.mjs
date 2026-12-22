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
  assert.equal(b.itemListElement[2].name, 'Afro Nation week after parties in Portimão');
  assert.ok(b.itemListElement[1].name);
});

/* Search Console : « validFrom » (ouverture des ventes), « performer » (line-up du répertoire), offres de la destination. */
import { readFileSync } from 'node:fs';
const brut = f => JSON.parse(readFileSync(new URL(`../donnees/pages/${f}.json`, import.meta.url), 'utf8'));
function lecteur(modif) {
  return async k => {
    const m = /^site:page:en:(.+)$/.exec(k);
    if (!m) return null;
    let d; try { d = brut(m[1]); } catch { return null; }
    return JSON.stringify(modif(m[1], d));
  };
}

test('offres : validFrom = ouverture des ventes ; la destination a sa fourchette de prix', async () => {
  const lire = lecteur((s, d) => (s === 'portimao' ? { ...d, statut: 'annonce', ouverture: '2027-01-15' } : d));
  const f = lds(await rendu('/portimao', lire)).find(o => o['@type'] === 'Event' && Array.isArray(o.subEvent));
  const avec = f.subEvent.filter(s => s.offers);
  assert.ok(avec.length > 0);
  for (const s of avec) assert.equal(s.offers.validFrom, '2027-01-15', s.name);
  assert.equal(f.offers['@type'], 'AggregateOffer');
  assert.equal(f.offers.priceCurrency, 'EUR');
  assert.equal(f.offers.validFrom, '2027-01-15');
  assert.equal(f.offers.lowPrice, String(Math.min(...avec.map(s => +s.offers.lowPrice)).toFixed(2)));
  assert.equal(f.offers.highPrice, String(Math.max(...avec.map(s => +s.offers.highPrice)).toFixed(2)));
});

test('performer : artistes du line-up (répertoire) sur la soirée, jamais inventés', async () => {
  const lire = lecteur((s, d) => {
    if (s === 'commun') return { ...d, artistes: [{ id: 'dj-test', nom: 'DJ Test' }] };
    if (s === 'portimao') return { ...d, evenements: d.evenements.map(e => (e.id === 'welcome-party' ? { ...e, lineup: [{ artiste: 'dj-test' }] } : e)) };
    return d;
  });
  const f = lds(await rendu('/portimao', lire)).find(o => o['@type'] === 'Event' && Array.isArray(o.subEvent));
  const w = f.subEvent.find(s => s.name === 'Welcome Party');
  assert.deepEqual(w.performer, [{ '@type': 'Person', name: 'DJ Test' }]);
  assert.ok(f.subEvent.filter(s => s.name !== 'Welcome Party').every(s => !s.performer), 'pas de performer sans line-up');
});

test('page d’une soirée (landing) : performer du line-up, validFrom à l’ouverture', async () => {
  const lire = lecteur((s, d) => {
    if (s === 'commun') return { ...d, artistes: [{ id: 'dj-test', nom: 'DJ Test' }] };
    if (s === 'portimao-2027-welcome-party') return { ...d, landing: true, lineup: [{ artiste: 'dj-test' }], ouverture: '2027-01-15' };
    return d;
  });
  const ev = lds(await rendu('/events/portimao-2027-welcome-party', lire)).find(o => o['@type'] === 'Event');
  assert.ok(ev, 'Event');
  assert.deepEqual(ev.performer, [{ '@type': 'Person', name: 'DJ Test' }]);
  if (ev.offers) assert.equal(ev.offers.validFrom, '2027-01-15');
});

test('/portimao : les guides (after parties…) restent liés quand « Plan your week » est masqué, sans doublon quand il est affiché', async () => {
  const sans = await rendu('/portimao', lecteur((s, d) => (s === 'portimao' ? { ...d, plan_actif: false } : d)));
  const faq = /<section[^>]*id="faq"[\s\S]*?<\/section>/.exec(sans)?.[0] || '';
  assert.match(faq, /href="\/afronation-after-parties-portimao"/, 'lien after parties dans la FAQ');
  assert.match(faq, /href="\/afronation-after-party-portimao"/);
  const avec = await rendu('/portimao', lecteur((s, d) => (s === 'portimao' ? { ...d, plan_actif: true } : d)));
  assert.equal((avec.match(/href="\/afronation-after-parties-portimao"/g) || []).length, 1, 'une seule maison quand le bloc guides est affiché');
});

test('guides after party : le titre (H1) porte la recherche « Afro Nation … after party », sans se dire officiel', async () => {
  for (const [chemin, h1] of [['/afronation-after-parties-portimao', 'Afro Nation week after parties in Portimão'], ['/afronation-after-party-portimao', 'The best Afro Nation week after party in Portimão']]) {
    const html = await rendu(chemin, lecteur((s, d) => d));
    const t = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    assert.equal(t, h1, chemin);
    assert.doesNotMatch(html.replace(/not affiliated with/gi, ''), /(official|partner|sponsor|presents|affiliated with)[^.<]{0,40}afro ?nation|afro ?nation[^.<]{0,40}(official|partner|sponsor)/i, chemin);
  }
});
