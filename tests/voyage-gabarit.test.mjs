// Gabarit unique pour tous les trips : chaque section se masque dans l'admin ; galerie photos/vidéos
// et liens Instagram des voyages (passés ou à venir), rien ne s'affiche quand c'est vide.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';

const jam = JSON.parse(readFileSync(new URL('../donnees/pages/jamaica.json', import.meta.url)));
const ctx = { url: 'https://x/jamaica', base: 'https://x', marque: { nom_long: 'Makena' } };
const corps = d => MODELES.voyage.rendre({ galerie: [], instagram: [], masquer: {}, ...d }, ctx).corps;
const champ = c => MODELES.voyage.schema.find(x => x.cle === c);

test('admin : sections masquables, galerie (photo + vidéo) et liens Instagram', () => {
  const m = champ('masquer');
  assert.equal(m?.type, 'groupe');
  for (const s of ['prix', 'programme', 'inclus', 'galerie', 'instagram', 'interet', 'faq']) assert.equal(m.champs.find(c => c.cle === s)?.type, 'booleen', s);
  assert.deepEqual(champ('galerie').champs.map(c => c.type), ['image', 'texte', 'video']);
  assert.deepEqual(champ('instagram').champs.map(c => c.cle), ['lien', 'titre', 'photo']);
});

test('galerie et Instagram : affichées quand remplies, absentes quand vides', () => {
  assert.doesNotMatch(corps(jam), /id="gal"|id="insta"/);
  const h = corps({ ...jam, galerie: [{ photo: 'images/accueil/wet.webp', alt: 'Pool party' }], instagram: [{ lien: 'https://www.instagram.com/p/DQwv3_WDUqY/', titre: 'Boat day recap' }] });
  assert.match(h, /<section class="fs-gal" id="gal">[\s\S]*<img src="\/images\/accueil\/wet.webp" srcset="[^"]+" sizes="[^"]+" alt="Pool party"/);
  assert.match(h, /<section class="vo-ig" id="insta">[\s\S]*<a class="vo-igc" href="https:\/\/www.instagram.com\/p\/DQwv3_WDUqY\/" target="_blank" rel="noopener">[\s\S]*Boat day recap/);
});

test('sections masquées : rien de la section, le reste de la page intact', () => {
  const h = corps({ ...jam, masquer: { prix: true, programme: true, inclus: true, interet: true, faq: true } });
  assert.doesNotMatch(h, /id="prix"|id="programme"|id="inclus"|id="interet"|class="fs-fq"/);
  assert.doesNotMatch(h, /href="#prix"|vo-garder/);
  assert.match(h, /id="top"/);
});
