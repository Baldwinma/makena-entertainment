// Page /trips : chaque voyage repris de sa page voyage publiée (dates et statut), voyages publiés absents ajoutés seuls.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voyagesAuto } from '../netlify/functions/lib/site/voyages-auto.mjs';
import { chargerPage, chargerVoyagesMenu } from '../netlify/functions/lib/site/contenu.mjs';

const LISTE = { voyages: [
  { titre: 'Ski weekend', lieu: 'Camelback, PA', debut: '2027-02-01', fin: '2027-02-02', statut: 'en_vente', age_min: 21, prix_des: '$255', texte: 'Saisi à la main', photo: '/a.webp', photo_alt: 'a', lien: '/afriskii' },
  { titre: 'Sans page', lieu: 'Ici', debut: '2027-08-01', fin: '2027-08-05', statut: 'interet', age_min: 18, texte: 'x', photo: '/b.webp', photo_alt: 'b', lien: 'https://exemple.com' },
] };
const v = (id, o) => ({ _id: id, _chemin: '/' + id, titre: id, accroche: 'Accroche ' + id, lieu: 'Lieu ' + id, pays: 'Jamaica', debut: '2027-04-21', fin: '2027-04-27',
  statut: 'interet', age_min: 18, photo: '/p.webp', photo_alt: 'p', tarifs: { liste: [{ prix: '~$1,050' }, { prix: '~$850' }] }, ...o });

test('ligne liée : dates et statut de la page voyage, texte saisi gardé ; voyage publié absent ajouté avec son prix le plus bas', () => {
  const pages = { afriskii: v('afriskii', { _chemin: '/afriskii', debut: '2027-02-04', fin: '2027-02-08', statut: 'interet' }), jamaica: v('jamaica') };
  const r = voyagesAuto(LISTE, pages);
  assert.deepEqual(r.map(x => x.lien), ['/afriskii', 'https://exemple.com', '/jamaica']);
  const a = r[0];
  assert.equal(a.debut, '2027-02-04'); assert.equal(a.fin, '2027-02-08'); assert.equal(a.statut, 'interet');
  assert.equal(a.titre, 'Ski weekend'); assert.equal(a.texte, 'Saisi à la main'); assert.equal(a.prix_des, '$255');
  const j = r[2];
  assert.equal(j.titre, 'jamaica'); assert.equal(j.texte, 'Accroche jamaica'); assert.equal(j.prix_des, '~$850'); assert.equal(j.lieu, 'Lieu jamaica');
  assert.equal(r[1].texte, 'x', 'ligne sans page gardée');
});

test('aucune page voyage : la liste reste celle saisie', () => {
  assert.deepEqual(voyagesAuto(LISTE, {}), LISTE.voyages);
});

test('/trips et le menu reprennent les pages voyage publiées', async () => {
  const lire = async () => null;
  const r = await chargerPage({ chemin: '/trips', lireReglage: lire });
  const a = r.contenu.voyages.find(x => x.lien === '/afriskii');
  const page = (await chargerPage({ chemin: '/afriskii', lireReglage: lire })).contenu;
  assert.equal(a.statut, page.statut); assert.equal(a.debut, page.debut);
  const menu = await chargerVoyagesMenu(lire, { maintenant: new Date('2026-12-14') });
  assert.ok(menu.some(m => m.href === '/jamaica'));
});
