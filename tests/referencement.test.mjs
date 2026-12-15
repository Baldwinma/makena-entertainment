import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RACINE, rendu } from './aide.mjs';

const html = await rendu('/');
const taille = f => { const b = readFileSync(join(RACINE, f)); if (b[0] === 0x89) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  for (let i = 2; i < b.length;) { const m = b[i + 1], l = b.readUInt16BE(i + 2); if (m >= 0xC0 && m <= 0xC2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + l; } };
const ld = () => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { const j = JSON.parse(m[1]); return j['@graph'] || [j]; });

test('référencement : image de partage 1200×630 avec le nouveau logo', () => {
  const og = html.match(/<meta property="og:image" content="([^"]+)">/)[1];
  assert.equal(og, 'https://makenaevents.com/images/partage-accueil.jpg');
  assert.match(html, /<meta name="twitter:image" content="https:\/\/makenaevents\.com\/images\/partage-accueil\.jpg">/);
  assert.match(html, /<meta property="og:image:width" content="1200">/);
  assert.match(html, /<meta property="og:image:height" content="630">/);
  assert.match(html, /<meta property="og:image:alt" content="[^"]{10,}">/);
  assert.deepEqual(taille('images/partage-accueil.jpg'), [1200, 630]);
  assert.ok(readFileSync(join(RACINE, 'images/partage-accueil.jpg')).length < 300000);
});

test('référencement : icônes du site au nouveau logo, aux bonnes tailles', () => {
  assert.deepEqual(taille('favicon.png'), [32, 32]);
  assert.deepEqual(taille('apple-touch-icon.png'), [180, 180]);
});

/* Les voyages de groupe ont quitté l'accueil (doublon « Group trips » retiré) : seul l'événement Portimão du tableau y a ses données. */
test('référencement : données structurées Organization et l’événement Portimão, sans prix', () => {
  const t = ld();
  const org = t.find(x => x['@type'] === 'Organization');
  assert.equal(org.logo, 'https://makenaevents.com/images/logo-makena-2026.png');
  const ev = t.filter(x => x['@type'] === 'Event');
  assert.deepEqual(ev.map(e => [e.name, e.startDate, e.endDate, e.url]), [
    ['Makena returns to Portimão', '2027-06-05', '2027-06-13', 'https://makenaevents.com/afronation'],
    ['Fête de la Musique, the Makena way', '2027-06-18', '2027-06-22', 'https://makenaevents.com/fete-de-la-musique'],
    ['AfroPlusFest DC is back', '2027-09-02', '2027-09-06', 'https://makenaevents.com/afro-plus-dc'],
  ]); /* une fiche Google par page destination publiée, reprise de sa page */
  for (const e of ev) {
    assert.equal(e.eventStatus, 'https://schema.org/EventScheduled');
    assert.equal(e.eventAttendanceMode, 'https://schema.org/OfflineEventAttendanceMode');
    assert.equal(e.location['@type'], 'Place');
    assert.ok(e.location.address.addressCountry);
    assert.equal(e.organizer.name, 'Makena Entertainment');
    assert.ok(/^https:\/\/makenaevents\.com\/images\//.test(e.image[0]));
    assert.ok(!JSON.stringify(e).match(/price|offers/i), 'aucun prix');
  }
  assert.equal(ev[0].location.address.addressLocality, 'Portimão');
});

test('référencement : texte de partage à jour (prochains voyages, pas un événement passé)', () => {
  for (const k of ['property="og:title"', 'property="og:description"', 'name="twitter:title"', 'name="twitter:description"']) {
    const v = html.match(new RegExp(`<meta ${k} content="([^"]+)">`))[1];
    assert.ok(!/Upcoming Afro Plus DC/.test(v), k);
  }
  assert.match(html.match(/<meta property="og:description" content="([^"]+)">/)[1], /Afriskii/);
});
