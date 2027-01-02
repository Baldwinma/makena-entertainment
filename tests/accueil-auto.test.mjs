import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accueilAuto } from '../netlify/functions/lib/site/accueil-auto.mjs';

const dest = (id, chemin, x = {}) => ({ _id: id, _chemin: chemin, _modele: 'festival', ville: 'Portimão', pays: 'Portugal', code_pays: 'PT', region: 'Faro',
  titre: 'Afronation week', accroche: 'Une semaine.', debut: '2027-06-05', fin: '2027-06-13', statut: 'annonce', ouverture: '', etiquette: 'Afronation week',
  photo_haut: 'images/accueil/boat.webp', carte: { couleur: '', vedette: false, bouton: '', ville_courte: '' }, ...x });

test('Coming up : une carte par destination publiée à venir, reprise de sa page', () => {
  const pages = { portimao: dest('portimao', '/portimao', { carte: { couleur: 'turquoise', vedette: true, bouton: 'See the events →', ville_courte: 'Porti' } }) };
  const r = accueilAuto({ prochain: { destination: 'portimao', libelle: 'Next' }, evenements: [] }, pages, '2027-01-01');
  assert.equal(r.evenements.length, 1);
  const c = r.evenements[0];
  assert.deepEqual([c.id, c.ville, c.court, c.debut, c.fin, c.sous_titre, c.photo, c.couleur, c.vedette, c.bouton.texte, c.bouton.href],
    ['portimao', 'Portimão', 'Porti', '2027-06-05', '2027-06-13', 'Afronation week', 'images/accueil/boat.webp', 'turquoise', true, 'See the events →', '/portimao']);
  assert.equal(c.seo.ville, 'Portimão');
  assert.equal(r.prochain.evenement, 'portimao');
  assert.equal(r.prochain.photo, '', 'la pastille prend la photo de la destination');
});

test('annonces : les lignes sans page restent, les lignes d’une page sont remplacées (anciens réglages repris)', () => {
  const pages = { portimao: dest('portimao', '/portimao') };
  const anciennes = [
    { id: 'berlin', ville: 'Berlin', debut: '2027-05-14', fin: '2027-05-17', bouton: { texte: 'Get notified →', href: '/sign-up' } },
    { id: 'portimao', ville: 'Vieux', court: '', couleur: 'orange', vedette: true, sous_titre: 'x', bouton: { texte: 'See the events →', href: 'https://makenaevents.com/portimao' }, seo: { nom: 'Afronation Portugal with Makena' } },
  ];
  const r = accueilAuto({ prochain: { evenement: 'portimao', libelle: 'Next', photo: 'images/vieux.webp' }, evenements: anciennes }, pages, '2027-01-01');
  assert.deepEqual(r.evenements.map(e => e.id), ['berlin', 'portimao']);
  const p = r.evenements[1];
  assert.equal(p.ville, 'Portimão');
  assert.equal(p.couleur, 'orange');
  assert.equal(p.vedette, true);
  assert.equal(p.bouton.texte, 'See the events →');
  assert.equal(p.seo.nom, 'Afronation Portugal with Makena');
  assert.equal(r.prochain.evenement, 'portimao');
  assert.equal(r.prochain.photo, '');
});

test('destination passée : plus dans Coming up', () => {
  const pages = { dc: dest('dc', '/afro-plus-dc', { debut: '2026-09-02', fin: '2026-09-06' }) };
  const r = accueilAuto({ prochain: { destination: 'dc', libelle: 'Next' }, evenements: [] }, pages, '2026-12-14');
  assert.equal(r.evenements.length, 0);
});

test('annonces : une ligne qui mène à l’ancienne adresse d’une destination ne fait pas de seconde carte', () => {
  const pages = { portimao: dest('portimao', '/portimao'), paris: dest('paris', '/paris', { ville: 'Paris', debut: '2027-06-18', fin: '2027-06-22', _anciens: ['/fete-de-la-musique'] }) };
  const anciennes = [
    { id: 'portimao', ville: 'Portimão', debut: '2027-06-05', bouton: { texte: 'See the events →', href: '/afronation' } },
    { id: 'paris', ville: 'Paris', debut: '2027-06-18', bouton: { texte: 'See the week →', href: '/fete-de-la-musique' } },
    { id: 'berlin', ville: 'Berlin', debut: '2027-05-14', bouton: { texte: 'Get notified →', href: '/sign-up' } },
  ];
  const r = accueilAuto({ prochain: { libelle: 'Next' }, evenements: anciennes }, pages, '2027-01-01');
  assert.deepEqual(r.evenements.map(e => e.id), ['berlin', 'portimao', 'paris']);
  assert.deepEqual(r.evenements.map(e => e.bouton.href), ['/sign-up', '/portimao', '/paris']);
  assert.equal(r.evenements[1].bouton.texte, 'See the events →', 'les réglages de l’ancienne ligne restent repris');
});
