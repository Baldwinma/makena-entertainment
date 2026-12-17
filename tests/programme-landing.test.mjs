// The Programme d'une destination : le nom d'un event mène à sa landing quand l'interrupteur de la destination est allumé
// et que la page de l'event est ouverte en landing ; sinon le nom reste du texte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { completer } from '../netlify/functions/lib/site/champs.mjs';
import { programmeAuto } from '../netlify/functions/lib/site/programme-auto.mjs';

const P = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url)));
const ctx = { base: 'https://makenaevents.com', url: 'https://makenaevents.com/x', page: { chemin: '/x' }, marque: { nom: 'Makena', nom_long: 'Makena Entertainment' }, repertoire: {} };
const carte = (h, id) => h.split(`data-id="${id}"`)[1].split('</article>')[0];
const rendre = (d, evs) => MODELES.festival.rendre(completer(MODELES.festival.schema, { ...P, ...d, evenements: evs }), ctx).corps;

test('programme auto : la ligne sait si la page de l’event est ouverte en landing', () => {
  const page = (id, o) => ({ _id: id, _chemin: '/events/' + id, nom: id, date: '2027-06-06', festival: { lien: '/afronation' }, ...o });
  const p = programmeAuto({ debut: '2027-06-05', fin: '2027-06-13', evenements: [] }, ['/afronation'],
    { a: page('a', { landing: true }), b: page('b', { landing: false }) });
  assert.equal(p.find(x => x.id === 'a').landing, true);
  assert.equal(p.find(x => x.id === 'b').landing, undefined);
});

test('admin : interrupteur « Nom de l’event → sa landing » sur la destination, éteint par défaut', () => {
  const c = MODELES.festival.schema.find(x => x.cle === 'programme_landings');
  assert.equal(c?.type, 'booleen');
  assert.notEqual(c.defaut, true);
});

test('allumé : le nom d’un event à landing ouverte est un lien vers sa page ; les autres restent du texte', () => {
  const [a, b, c] = P.evenements;
  const evs = [{ ...a, page: '/events/a', landing: true }, { ...b, page: '/events/b' }, { ...c, page: '', landing: true }, ...P.evenements.slice(3)];
  const h = rendre({ programme_landings: true }, evs);
  assert.match(carte(h, a.id), /<h4><a class="fs-nl" href="\/events\/a">/);
  assert.doesNotMatch(carte(h, b.id), /<h4><a/);
  assert.doesNotMatch(carte(h, c.id), /<h4><a/);
});

test('éteint : aucun nom en lien, même avec une landing ouverte', () => {
  const [a] = P.evenements;
  const h = rendre({ programme_landings: false }, [{ ...a, page: '/events/a', landing: true }, ...P.evenements.slice(1)]);
  assert.doesNotMatch(carte(h, a.id), /<h4><a/);
});
