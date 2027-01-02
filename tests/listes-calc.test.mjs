// Admin Ventes › Clients › Listes et groupes : calculs (personnes sans doublon, jours, état et ordre des groupes).
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { personnes, chercher, quand, nomListe, etatGroupe, sansRetires, rangerGroupes, resteEncaisser, tempsRestant } from '../assets/admin/listes-calc.js';

const LISTES = [
  { liste: 'notif:paris', type: 'notif', id: 'paris', nom: 'paris', inscrits: [{ email: 'Ana@x.io', t: '2026-12-02T10:00:00Z', choix: ['Afrobeats'], tel: '+33612345678' }, { email: 'bo@x.io', t: '2026-12-01T10:00:00Z' }] },
  { liste: 'membres:site', type: 'membres', id: 'site', nom: 'Sign up', inscrits: [{ email: 'ana@x.io', prenom: 'Ana', nom: 'Lima', t: '2026-12-05T10:00:00Z' }] },
  { liste: 'attente:dc_boat', type: 'attente', id: 'dc_boat', nom: 'All White Boat', inscrits: [{ email: 'cy@x.io', t: '2026-12-03T10:00:00Z', alerte: '2026-12-04T10:00:00Z' }, { email: 'dan@x.io', t: '' }] },
];

test('personnes : une ligne par e-mail (majuscules ignorées), listes et infos réunies, dernière inscription en premier, sans date à la fin', () => {
  const l = personnes(LISTES);
  assert.deepEqual(l.map(p => p.email), ['ana@x.io', 'cy@x.io', 'bo@x.io', 'dan@x.io']);
  assert.deepEqual([l[0].prenom, l[0].nom, l[0].tel, l[0].choix], ['Ana', 'Lima', '+33612345678', ['Afrobeats']]);
  assert.deepEqual(l[0].listes.map(x => x.liste), ['membres:site', 'notif:paris']);
  assert.equal(l[1].listes[0].alerte, '2026-12-04T10:00:00Z');
  assert.deepEqual(personnes([]), []);
  assert.equal(personnes([LISTES[0], LISTES[0]])[0].listes.length, 1, 'deux fois la même liste : dite une fois');
});

test('chercher : nom, e-mail, téléphone (espaces ignorés), envie, accents ignorés', () => {
  const l = personnes([...LISTES, { liste: 'notif:portimao', type: 'notif', id: 'portimao', nom: 'portimao', inscrits: [{ email: 'z@x.io', prenom: 'Zoé', t: '2026-12-01T00:00:00Z' }] }]);
  const q = s => chercher(l, s).map(p => p.email);
  assert.deepEqual(q('lima'), ['ana@x.io']); assert.deepEqual(q('06 12') , []); assert.deepEqual(q('612 345'), ['ana@x.io']);
  assert.deepEqual(q('zoe'), ['z@x.io']); assert.deepEqual(q('afrobeats'), ['ana@x.io']); assert.equal(q('  ').length, 5);
});

test('quand : aujourd’hui, hier, cette semaine, puis le mois ; date absente ou fausse : inconnue ; futur : aujourd’hui', () => {
  const m = new Date(2026, 11, 20, 15, 0);
  const d = (...x) => new Date(...x).toISOString();
  assert.equal(quand(d(2026, 11, 20, 0, 1), m), 'auj'); assert.equal(quand(d(2026, 11, 19, 23, 59), m), 'hier');
  assert.equal(quand(d(2026, 11, 14, 8), m), 'semaine'); assert.equal(quand(d(2026, 11, 13, 8), m), '2026-12');
  assert.equal(quand(d(2025, 10, 3, 8), m), '2025-11'); assert.equal(quand('', m), 'inconnue'); assert.equal(quand('zz', m), 'inconnue');
  assert.equal(quand(d(2026, 11, 21, 8), m), 'auj');
});

test('nomListe : nom de la destination quand il est connu, sinon adresse mise au propre', () => {
  const dest = [{ id: 'portimao', nom: 'Portimão' }];
  assert.equal(nomListe({ type: 'notif', id: 'portimao', nom: 'portimao' }, dest), 'Portimão');
  assert.equal(nomListe({ type: 'notif', id: 'washington-dc', nom: 'washington-dc' }, dest), 'Washington dc');
  assert.equal(nomListe({ type: 'attente', id: 'dc_boat', nom: 'All White Boat' }, dest), 'All White Boat');
});

const g = (id, expire, statuts, plus = {}) => ({ id, nomSoiree: id, cree: '2026-12-01T10:00:00Z', expire, montant: 1500, devise: 'eur', clos: false, parts: statuts.map((s, i) => ({ nom: 'P' + i, email: `p${i}@x.io`, statut: s })), payees: statuts.filter(s => s === 'paye').length, ...plus });

test('groupes : état, ordre (délai le plus proche d’abord, puis terminés du plus récent) et reste à encaisser', () => {
  const l = [
    g('fini', '2026-12-02T10:00:00Z', ['paye', 'libere']), g('loin', '2026-12-22T10:00:00Z', ['paye', 'attente', 'attente']),
    g('proche', '2026-12-20T18:00:00Z', ['attente', 'paye'], { devise: 'usd' }), g('annule', '2026-12-20T18:00:00Z', ['paye', 'libere'], { annule: 'x', clos: true, cree: '2026-12-03T10:00:00Z' }), g('complet', '2026-12-20T18:00:00Z', ['paye', 'paye'], { cree: '2026-12-02T10:00:00Z' }),
  ];
  assert.deepEqual(l.map(etatGroupe), ['fini', 'cours', 'cours', 'annule', 'complet']);
  assert.deepEqual(rangerGroupes(l).map(x => x.id), ['proche', 'loin', 'annule', 'complet', 'fini']);
  assert.deepEqual(resteEncaisser(l), { eur: 3000, usd: 1500 });
  assert.deepEqual(resteEncaisser([]), {});
});

test('tempsRestant : jours et heures, puis heures, puis minutes ; passé ou date fausse : null', () => {
  const m = new Date('2026-12-20T10:00:00Z');
  assert.deepEqual(tempsRestant('2026-12-22T13:30:00Z', m), { j: 2, h: 3, m: 30, minutes: 3090 });
  assert.equal(tempsRestant('2026-12-20T09:59:00Z', m), null); assert.equal(tempsRestant('', m), null);
});

test('rendement : par liste, ceux qui ont acheté après leur inscription ; achats illisibles : rien', async () => {
  const { rendement, groupesPresses } = await import('../assets/admin/listes-calc.js');
  const achats = { 'ana@x.io': [{ nom: 'Paris', t: '2026-12-04T10:00:00Z' }], 'cy@x.io': [{ nom: 'Boat', t: '2025-01-01T10:00:00Z' }] };
  assert.deepEqual(rendement(LISTES, achats).map(l => [l.liste, l.acheteurs, l.total]), [['notif:paris', 1, 2], ['attente:dc_boat', 0, 2], ['membres:site', 0, 1]]);
  assert.equal(rendement(LISTES, null), null);
  const m = new Date('2026-12-20T10:00:00Z');
  assert.equal(groupesPresses([g('a', '2026-12-20T18:00:00Z', ['attente']), g('b', '2026-12-22T18:00:00Z', ['attente']), g('c', '2026-12-20T18:00:00Z', ['paye'])], m), 1);
});

test('groupe : un ami retiré ne compte plus (tout payé sans lui), et les numéros des parts restent ceux du serveur', () => {
  const g = { parts: [{ nom: 'Léa', statut: 'paye' }, { nom: 'Sam', statut: 'libere', retire: true }, { nom: 'Ines', statut: 'paye' }] };
  assert.equal(etatGroupe(g), 'complet');
  assert.deepEqual(sansRetires(g).parts.map(p => [p.nom, p.k]), [['Léa', 0], ['Ines', 2]]);
});
