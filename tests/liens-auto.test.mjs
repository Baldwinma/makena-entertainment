import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liensAuto, composerLiens } from '../netlify/functions/lib/site/liens-auto.mjs';

const AUJ = '2027-01-10';
const portimao = { _id: 'portimao', _modele: 'festival', _chemin: '/portimao', _anciens: ['/afronation'], ville: 'Portimão', titre: 'Makena returns to Portimão', debut: '2027-06-05', fin: '2027-06-13', photo_haut: 'https://x.test/p.webp',
  evenements: [
    { id: 'welcome', nom: 'Welcome Party', date: '2027-06-05', debut: '22:00', fin: '04:00', page: '/events/welcome' },
    { id: 'white', nom: 'All White Night', date: '2027-06-08', debut: '22:00', fin: '04:00' },
    { id: 'closing', nom: 'Closing Night', date: '2027-06-13', debut: '22:00' }] };
const jamaica = { _id: 'jamaica', _modele: 'voyage', _chemin: '/jamaica', titre: 'Jamaica', lieu: 'North coast, Jamaica', debut: '2027-04-21', fin: '2027-04-27', photo: 'https://x.test/j.webp' };
const punta = { _id: 'punta-cana', _modele: 'voyage', _chemin: '/punta-cana', lieu: 'Punta Cana', debut: '2026-11-11', fin: '2026-11-15', photo: 'https://x.test/pc.webp' };
const pages = { portimao, jamaica, 'punta-cana': punta };
const pick = (o, k) => Object.fromEntries(k.map(x => [x, o[x]]));

test('destination publiée sans réglage : visible, à valider, valeurs de la page', () => {
  const r = liensAuto({}, { portimao }, {}, AUJ);
  assert.deepEqual(pick(r.destinations[0], ['ref', 'nom', 'lien', 'visible', 'valide', 'auto']),
    { ref: 'portimao', nom: 'Portimão', lien: '/portimao', visible: true, valide: false, auto: true });
  assert.deepEqual(r.destinations[0].photos, ['https://x.test/p.webp']);
});

test('dates affichées : « Jun 5–13, 2027 »', () => {
  assert.equal(liensAuto({}, { portimao }, {}, AUJ).destinations[0].dates, 'Jun 5–13, 2027');
});

test('voyage : nom = titre de la page (pas le lieu), photo = photo du haut', () => {
  const d = liensAuto({}, { jamaica }, {}, AUJ).destinations[0];
  assert.equal(d.nom, 'Jamaica');
  assert.deepEqual(d.photos, ['https://x.test/j.webp']);
});

test('surcharge vide = valeur de la page ; surcharge remplie la remplace', () => {
  const c = { destinations: [{ ref: 'portimao', nom: '', dates: 'June 2027', sous_titre: 'Afro Nation week after parties', photos: [{ image: 'https://x.test/a.webp' }], lien: '/afronation-after-party-portimao', bouton: 'See the week' }] };
  const d = liensAuto(c, { portimao }, {}, AUJ).destinations[0];
  assert.deepEqual(pick(d, ['nom', 'dates', 'sous_titre', 'lien', 'bouton']), { nom: 'Portimão', dates: 'June 2027', sous_titre: 'Afro Nation week after parties', lien: '/afronation-after-party-portimao', bouton: 'See the week' });
  assert.deepEqual(d.photos, ['https://x.test/a.webp']);
});

test('dernier jour passé : passe=true, absent du site, présent pour l’Admin', () => {
  assert.equal(liensAuto({}, pages, {}, AUJ).destinations.some(d => d.ref === 'punta-cana'), false);
  const d = liensAuto({}, pages, {}, AUJ, { tout: true }).destinations.find(x => x.ref === 'punta-cana');
  assert.equal(d.passe, true);
  assert.equal(d.visible, false);
});

test('masquée dans l’Admin : absente du site', () => {
  const r = liensAuto({ destinations: [{ ref: 'jamaica', visible: false }] }, pages, {}, AUJ);
  assert.equal(r.destinations.some(d => d.ref === 'jamaica'), false);
});

test('réglage dont la page n’est plus publiée : absente=true, non visible', () => {
  const c = { destinations: [{ ref: 'afriskii', nom: 'Afriskii', visible: true }] };
  assert.equal(liensAuto(c, pages, {}, AUJ).destinations.some(d => d.ref === 'afriskii'), false);
  const d = liensAuto(c, pages, {}, AUJ, { tout: true }).destinations.find(x => x.ref === 'afriskii');
  assert.equal(d.absente, true);
  assert.equal(d.visible, false);
});

test('soirées ★ seulement, passées retirées, dans l’ordre choisi, format court', () => {
  const c = { destinations: [{ ref: 'portimao', avant: ['closing', 'welcome', 'disparue'] }] };
  const d = liensAuto(c, { portimao }, {}, AUJ).destinations[0];
  assert.deepEqual(d.avant.map(s => s.id), ['closing', 'welcome']);
  assert.deepEqual(pick(d.avant[1], ['jour', 'mois', 'nom', 'horaire', 'lien']), { jour: '05', mois: 'JUN', nom: 'Welcome Party', horaire: '10 PM – 4 AM', lien: '/events/welcome' });
  assert.equal(d.avant[0].lien, '/portimao#programme');
  const tard = liensAuto(c, { portimao }, {}, '2027-06-10').destinations[0];
  assert.deepEqual(tard.avant.map(s => s.id), ['closing']);
});

test('aucune ★ choisie (absente ou liste vide) : aucune soirée étoilée', () => {
  for (const c of [{}, { destinations: [{ ref: 'portimao', avant: [] }] }]) assert.deepEqual(liensAuto(c, { portimao }, {}, AUJ).destinations[0].avant, []);
});

test('Admin : toutes les soirées à venir proposées pour les ★', () => {
  const d = liensAuto({}, { portimao }, {}, AUJ, { tout: true }).destinations[0];
  assert.deepEqual(d.possibles.map(s => s.id), ['welcome', 'white', 'closing']);
});

test('ordre par date, puis ordre manuel qui l’emporte', () => {
  assert.deepEqual(liensAuto({}, pages, {}, AUJ).destinations.map(d => d.ref), ['jamaica', 'portimao']);
  const c = { destinations: [{ ref: 'portimao', ordre: 1 }, { ref: 'jamaica', ordre: 2 }] };
  assert.deepEqual(liensAuto(c, pages, {}, AUJ).destinations.map(d => d.ref), ['portimao', 'jamaica']);
});

test('annonce sans page validée : mêlée aux destinations, triée par date', () => {
  const c = { annonces: [{ nom: 'Berlin', debut: '2027-05-14', dates: 'May 14–17, 2027', sous_titre: 'Makena × KDK', lien: '/sign-up', bouton: 'Get notified', photos: [], visible: true, valide: true },
    { nom: 'London', debut: '2027-08-01', lien: '/sign-up', visible: true, valide: false }] };
  const r = liensAuto(c, pages, {}, AUJ);
  assert.deepEqual(r.destinations.map(d => d.nom), ['Jamaica', 'Berlin', 'Portimão']);
  assert.equal(r.destinations[1].auto, false);
});

test('externes et réseaux : seulement validés, visibles et sûrs', () => {
  const c = { externes: [
    { nom: 'Eventbrite', url: 'https://www.eventbrite.com/o/x', icone: 'eventbrite', visible: true, valide: true },
    { nom: 'Bad', url: 'javascript:alert(1)', visible: true, valide: true },
    { nom: 'Vide', url: '', visible: true, valide: true },
    { nom: 'Shotgun', url: 'https://shotgun.live/x', visible: false, valide: true },
    { nom: 'Wait', url: 'https://x.test', visible: true, valide: false }],
  reseaux: [{ nom: 'Instagram', url: 'https://www.instagram.com/makena_entertainment', icone: 'instagram', visible: true, valide: true }] };
  const r = liensAuto(c, {}, {}, AUJ);
  assert.deepEqual(r.externes.map(x => x.nom), ['Eventbrite']);
  assert.deepEqual(r.reseaux.map(x => x.nom), ['Instagram']);
  assert.equal(liensAuto(c, {}, {}, AUJ, { tout: true }).externes.length, 5);
});

test('pages null ou illisibles : aucune erreur', () => {
  assert.deepEqual(liensAuto({}, null, null, AUJ).destinations, []);
  assert.deepEqual(liensAuto({}, { x: null, y: { _id: 'y', _modele: 'festival' } }, {}, AUJ).destinations, []);
});

/* ---------- page « Courant » : une destination en vedette, ses soirées, les autres lieux, les groupes ---------- */
const vente = { ...portimao, statut: 'en_vente', photo_haut: 'images/accueil/boat.webp', evenements: [
  { id: 'welcome', nom: 'Welcome Party', date: '2027-06-05', debut: '22:00', photo: 'images/accueil/boat.webp', billet_id: 'pt27_welcome_party' },
  { id: 'white', nom: 'All White Night', date: '2027-06-08', debut: '22:00' }],
  packages: { liste: [{ billet_id: 'pt27_pass_3', nom: '3X Access Pass' }, { billet_id: 'pt27_pass_all', nom: 'VIP Infinite Pass' }] } };
const paris = { _id: 'paris', _modele: 'festival', _chemin: '/paris', ville: 'Paris', debut: '2027-06-18', fin: '2027-06-22', statut: 'annonce', photo_haut: 'images/accueil/roof.webp' };
const compose = (c, p, auj = AUJ) => composerLiens(liensAuto(c, p, {}, auj));

test('vedette : la destination en vente passe devant, même si une autre est plus proche', () => {
  const r = compose({}, { jamaica, portimao: vente, paris });
  assert.equal(r.vedette.ref, 'portimao');
  assert.equal(r.vedette.prix, 1500);
  assert.equal(r.vedette.devise, 'eur');
  assert.equal(r.vedette.billets, '/portimao#programme');
  assert.deepEqual(r.lieux.map(x => x.ref), ['jamaica', 'paris']);
});

test('soirées : jour en clair, photo et prix automatiques ; sans billet, pas de prix', () => {
  const [a, b] = compose({}, { portimao: vente }).soirees;
  assert.deepEqual(pick(a, ['quand', 'photo', 'prix', 'billet']), { quand: 'Sat, Jun 5', photo: 'images/accueil/boat.webp', prix: 1500, billet: 'pt27_welcome_party' });
  assert.equal(b.prix, null);
});

test('ventes pas ouvertes : pas en vente ; ouvertes toutes seules à la date', () => {
  const p = { portimao: { ...vente, statut: 'annonce', ouverture: '2027-02-01' } };
  assert.equal(compose({}, p).vedette.enVente, false);
  assert.equal(compose({}, p, '2027-02-01').vedette.enVente, true);
  const cache = compose({}, { portimao: { ...vente, statut: 'annonce_cache' } });
  assert.equal(cache.vedette.prix, null);
  assert.equal(cache.soirees[0].prix, null);
  assert.deepEqual(cache.vedette.passes, []);
});

test('pass : noms repris de la page, sans le mot « Pass »', () => {
  assert.deepEqual(compose({}, { portimao: vente }).vedette.passes.map(p => p.nom), ['3X Access', 'VIP Infinite']);
});

test('photo 3/4 : celle choisie dans l’Admin, sinon celle du dépôt, sinon celle de la page', () => {
  const c = { destinations: [{ ref: 'portimao', photos: [{ image: 'images/accueil/red.webp' }] }] };
  assert.equal(compose(c, { portimao: vente }).vedette.photo, 'images/accueil/red.webp');
  assert.equal(compose({}, { portimao: vente }).vedette.photo, 'images/liens/portimao.webp');
  assert.equal(compose({}, { rome: { ...vente, _id: 'rome' } }).vedette.photo, 'images/accueil/boat.webp');
});

test('groupes : ceux de l’Admin ; sinon le lien WhatsApp déjà saisi, jamais répété plus bas', () => {
  const wa = { nom: 'WhatsApp community', url: 'https://chat.whatsapp.com/abc', visible: true, valide: true };
  const eb = { nom: 'Eventbrite', url: 'https://www.eventbrite.com/o/x', visible: true, valide: true };
  const sans = compose({ externes: [wa, eb], reseaux: [eb] }, {});
  assert.deepEqual(sans.groupes.map(g => g.nom), ['WhatsApp community']);
  assert.deepEqual(sans.externes, []);
  const avec = compose({ externes: [eb], groupes: [{ nom: 'Paris', url: 'https://chat.whatsapp.com/p', visible: true, valide: true }, { nom: 'Off', url: 'https://chat.whatsapp.com/o', visible: false, valide: true }] }, {});
  assert.deepEqual(avec.groupes.map(g => g.nom), ['Paris']);
  assert.deepEqual(avec.externes.map(g => g.nom), ['Eventbrite']);
});

test('aucune destination : pas de vedette, aucune erreur', () => {
  const r = compose({}, {});
  assert.equal(r.vedette, null);
  assert.deepEqual([r.soirees, r.lieux], [[], []]);
});

test('visuel provisoire (titre écrit) : la vignette prend la photo ; une vraie photo de l’Admin l’emporte', () => {
  const avec = photo => compose({}, { portimao: { ...vente, evenements: [{ id: 'w', nom: 'W', date: '2027-06-05', photo }] } }).soirees[0].photo;
  assert.equal(avec('images/festival/portimao-2027/welcome-party.webp'), 'images/liens/soirees/welcome-party.webp');
  assert.equal(avec('images/accueil/red.webp'), 'images/accueil/red.webp');
});

/* ---------- nombre de soirées choisi dans l'Admin ---------- */
const serie = { ...vente, evenements: Array.from({ length: 9 }, (_, i) => ({ id: 's' + (i + 1), nom: 'S' + (i + 1), date: `2027-06-0${i + 1}` })) };
const ids = (c, nombre, p = { portimao: serie }) => composerLiens(liensAuto(c, p, {}, AUJ), nombre).soirees.map(s => s.id).join(' ');

test('nombre de soirées : 3 sans réglage, sinon celui de l’Admin ; jamais plus que le programme', () => {
  assert.equal(ids({}), 's1 s2 s3');
  assert.equal(ids({}, 5), 's1 s2 s3 s4 s5');
  assert.equal(ids({}, 1), 's1');
  assert.equal(ids({}, 15).split(' ').length, 9);
  for (const faux of [null, 0, -4, NaN, '7']) assert.ok(ids({}, faux).length > 0, 'valeur ' + faux);
});

test('★ d’abord, complétées par les prochaines jusqu’au nombre choisi', () => {
  const c = { destinations: [{ ref: 'portimao', avant: ['s8', 's5'] }] };
  assert.equal(ids(c, 4), 's8 s5 s1 s2');
  assert.equal(ids(c, 1), 's8 s5', 'une ★ se voit toujours');
});

test('★ d’une autre destination : comptée dans le nombre', () => {
  const autre = { ...serie, _id: 'rome', _chemin: '/rome', statut: 'annonce', debut: '2027-07-01', fin: '2027-07-04', evenements: [{ id: 'r1', nom: 'R1', date: '2027-07-01' }, { id: 'r2', nom: 'R2', date: '2027-07-02' }] };
  assert.equal(ids({ destinations: [{ ref: 'rome', avant: ['r2'] }] }, 3, { portimao: serie, rome: autre }), 'r2 s1 s2');
});
