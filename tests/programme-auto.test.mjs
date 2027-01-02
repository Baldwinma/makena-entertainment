// Programme d'une destination : rempli par les pages soirée qui la citent (une seule saisie), dans les dates de l'édition.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { programmeAuto } from '../netlify/functions/lib/site/programme-auto.mjs';
import { chargerPage } from '../netlify/functions/lib/site/contenu.mjs';

const FEST = { debut: '2027-06-05', fin: '2027-06-13', evenements: [
  { id: 'welcome', nom: 'Ancien nom', date: '2027-06-05', debut: '20:00', type: 'nuit', description: 'Saisie à la main', photo: '/a.webp', page: '/events/welcome', autres_billets: [{ billet_id: 'vip' }] },
  { id: 'sans-page', nom: 'Sans page', date: '2027-06-07', debut: '14:00', type: 'jour', description: 'x', photo: '/b.webp' },
] };
const ev = (id, o) => ({ _id: id, _chemin: '/events/' + id, nom: id, accroche: 'Accroche ' + id, date: '2027-06-06', debut: '22:00', type: 'nuit', photo: '/p.webp', festival: { lien: '/portimao' }, ...o });

test('page soirée = source : fusion avec la ligne du programme, ajout des nouvelles, hors dates ignorées, tri par date', () => {
  const pages = {
    welcome: ev('welcome', { nom: 'Welcome Party', date: '2027-06-05', debut: '21:00', billet_id: 'pt27_welcome' }),
    neuve: ev('neuve', { nom: 'Nouvelle soirée', date: '2027-06-06', debut: '15:00', festival: { lien: 'https://makenaevents.com/portimao' } }),
    vieille: ev('vieille', { date: '2026-06-06' }),
    ailleurs: ev('ailleurs', { festival: { lien: '/afro-plus-dc' } }),
  };
  const p = programmeAuto(FEST, ['/portimao', '/makena-all-packages-portimao'], pages);
  assert.deepEqual(p.map(x => x.id), ['welcome', 'neuve', 'sans-page']);
  const w = p[0];
  assert.equal(w.nom, 'Welcome Party'); assert.equal(w.debut, '21:00'); assert.equal(w.description, 'Accroche welcome');
  assert.equal(w.billet_id, 'pt27_welcome'); assert.deepEqual(w.autres_billets, [{ billet_id: 'vip' }], 'champs propres au programme gardés');
  assert.equal(p[1].page, '/events/neuve');
  assert.equal(p[2].description, 'x', 'ligne sans page gardée telle quelle');
});

test('chargerPage : le programme de Portimão garde ses 13 soirées, reprises de leurs pages', async () => {
  const r = await chargerPage({ chemin: '/portimao', lireReglage: async () => null });
  assert.equal(r.contenu.evenements.length, 13);
  assert.ok(r.contenu.evenements.every(e => e.page && e.description));
});

test('créer une soirée sous sa destination : la destination parente est remplie (le programme la reprend)', async () => {
  const { traiter } = await import('../netlify/functions/lib/site/admin.mjs');
  const { baseMemoire, createAdminToken } = await import('./aide-admin.mjs');
  const base = baseMemoire();
  const r = await traiter(new Request('https://x/a', { method: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') },
    body: JSON.stringify({ action: 'creer', modele: 'evenement', parent: 'dc', titre: 'Rooftop', chemin: '/events/dc-rooftop', versionIndex: null }) }), { base, purger: async () => true });
  assert.equal(r.status, 200);
  const { id } = await r.json();
  const c = JSON.parse(base.m.get('site:brouillon:en:' + id).value);
  assert.deepEqual(c.festival, { nom: 'AfroPlusFest DC', lien: '/afro-plus-dc' });
});

test('soirée renommée : sa ligne liée à l’ancienne adresse est reprise, sans doublon', () => {
  const fest = { debut: '2027-06-05', fin: '2027-06-13', evenements: [{ id: 'vieux', nom: 'Vieux', date: '2027-06-06', debut: '20:00', page: '/events/old' }] };
  const pages = { neuf: ev('neuf', { _chemin: '/events/new', _anciens: ['/events/old'], nom: 'Nouveau' }) };
  const p = programmeAuto(fest, ['/portimao'], pages);
  assert.equal(p.length, 1); assert.equal(p[0].nom, 'Nouveau'); assert.equal(p[0].page, '/events/new');
});
