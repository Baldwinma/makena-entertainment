// Nom d'une soirée sur le billet, l'e-mail et Stripe = le nom affiché sur le site (renommé dans l'admin),
// jamais le nom interne du catalogue (« Sunday Funday » devenu « Old School Music Party », le 6 juin n'est pas un brunch).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { nomsAffiches } from '../netlify/functions/lib/site/contenu.mjs';

const require = createRequire(import.meta.url);
const { avecNomsAffiches, nomAffiche } = require('../netlify/functions/lib/noms-soirees.js');

const portimao = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url), 'utf8'));
const renomme = { ...portimao, evenements: portimao.evenements.map(e =>
  e.billet_id === 'pt27_sunday_funday' ? { ...e, nom: 'Old School Music Party' }
  : e.billet_id === 'pt27_brunch_day_party_june_6' ? { ...e, nom: 'RNB Day Party' } : e) };
const lecteur = async k => (k === 'site:page:en:portimao' ? JSON.stringify(renomme) : null);

test('nom affiché de chaque soirée lu dans le programme publié de la destination', async () => {
  const noms = await nomsAffiches(lecteur);
  assert.equal(noms.get('pt27_sunday_funday'), 'Old School Music Party');
  assert.equal(noms.get('pt27_brunch_day_party_june_6'), 'RNB Day Party');
  assert.equal(noms.get('pt27_brunch_day_party_june_13'), 'Brunch & Day Party');
});

test('nom affiché des pass lu dans les packages de la destination', async () => {
  const noms = await nomsAffiches(lecteur);
  const p = portimao.packages.liste.find(x => x.billet_id === 'pt27_pass_5');
  assert.equal(noms.get('pt27_pass_5'), p.nom);
});

test('base en panne : liste vide, jamais d’erreur', async () => {
  const noms = await nomsAffiches(async () => { throw new Error('panne'); });
  assert.ok(noms instanceof Map);
});

test('billets : nom de la soirée remplacé par son nom affiché, nom interne gardé sinon, lignes d’origine intactes', () => {
  const noms = new Map([['pt27_sunday_funday', 'Old School Music Party']]);
  const billets = [
    { ticket_code: 'A', ticket_id: 'pt27_sunday_funday', event_name: 'Sunday Funday' },
    { ticket_code: 'B', ticket_id: 'inconnu', event_name: 'Autre' },
    { ticket_code: 'C', event_name: 'Sans id' },
  ];
  const r = avecNomsAffiches(billets, noms);
  assert.deepEqual(r.map(b => b.event_name), ['Old School Music Party', 'Autre', 'Sans id']);
  assert.equal(billets[0].event_name, 'Sunday Funday');
  assert.equal(nomAffiche(noms, 'pt27_sunday_funday', 'Sunday Funday'), 'Old School Music Party');
  assert.equal(nomAffiche(noms, 'x', 'Repli'), 'Repli');
  assert.equal(nomAffiche(null, 'x', 'Repli'), 'Repli');
});
