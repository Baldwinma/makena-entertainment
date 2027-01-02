// Une fois la date passée, rien ne reste « à venir » : annonces de l'accueil, destination, voyage, cartes « Next event », fenêtre de sortie.
// L'horloge est fixée avant tout import : chaque moment tourne dans son propre processus.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/* sans promisify : la suite remplace execFile pour suivre les lectures, et sa version « promesse » se perd */
const lancer = (...a) => new Promise((ok, ko) => execFile(...a, (e, stdout) => (e ? ko(e) : ok(stdout)))), RACINE = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = `
globalThis.__horlogeFixe = true; /* le jour choisi ici remplace celui de tests/horloge.mjs */
const V = Date, t0 = V.parse(process.argv[1]);
globalThis.Date = class extends V { constructor(...a) { a.length ? super(...a) : super(t0); } static now() { return t0; } };
const { rendu, enVente } = await import('./tests/aide.mjs');
const { chargerPage, chargerCommun } = await import('./netlify/functions/lib/site/contenu.mjs');
const { readFileSync: lireFichier } = await import('node:fs');
const s = {};
for (const p of ['/', '/portimao', '/paris', '/jamaica', '/trips', '/sign-up']) s[p] = await rendu(p, enVente);
const st = async id => (await chargerPage({ id, lireReglage: enVente }))?.contenu;
const soiree = async k => { const v = await enVente(k); return k === 'site:page:en:portimao-2027-welcome-party' ? JSON.stringify({ ...JSON.parse(v || lireFichier('donnees/pages/portimao-2027-welcome-party.json', 'utf8')), statut: 'annonce', landing: true }) : v; };
s.landing = await rendu('/events/portimao-2027-welcome-party', soiree);
s.accueil = (await st('accueil')).evenements.map(e => e.id + ' ' + (e.fin || e.debut));
s.voyages = (await st('trips')).voyages.map(v => v.fin + ' ' + v.statut);
s.cible = (await st('sign-up')).cible;
s.sortie = (await chargerCommun(enVente)).sortie;
process.stdout.write('\\n#DEBUT#' + JSON.stringify(s) + '#FIN#', () => process.exit(0));`;
const a = async quand => JSON.parse((await lancer(process.execPath, ['--input-type=module', '-e', SCRIPT, quand], { cwd: RACINE, maxBuffer: 5e7, env: { ...process.env, NODE_TEST_CONTEXT: undefined } })).split('#DEBUT#')[1].split('#FIN#')[0]);
const [avant, pendant, apres, loin] = await Promise.all(['2027-01-10T12:00:00Z', '2027-06-13T23:30:00Z', '2027-06-16T12:00:00Z', '2029-01-10T12:00:00Z'].map(a));

test('accueil : une annonce passée quitte « Coming up » et n’est jamais le prochain événement', () => {
  assert.ok(avant.accueil.some(x => x.endsWith('2027-05-17')), 'visible avant sa date');
  assert.deepEqual(apres.accueil.filter(x => x.split(' ').pop() < '2027-06-16'), []);
  assert.ok(Date.parse(/data-cible="([^"]+)"/.exec(apres['/'])[1]) > Date.parse('2027-06-16'), 'compte à rebours vers une date à venir');
  assert.deepEqual(loin.accueil, [], 'plus rien à venir : liste vide, page toujours rendue');
  assert.ok(loin['/'].includes('<h1'));
});

test('destination : en vente pendant la semaine, plus aucun achat ni compte à rebours après', () => {
  assert.match(avant['/portimao'], /class="fs-dr" data-ticket-id/);
  assert.match(pendant['/portimao'], /class="fs-dr" data-ticket-id/, 'la dernière nuit se vend encore');
  for (const r of [/class="fs-dr" data-ticket-id/, /id="passes"/, /Get a pass/, /schema\.org\/InStock/]) assert.doesNotMatch(apres['/portimao'], r);
  assert.match(apres['/portimao'], /data-mk-ev="fest_notify"/, 'on garde le contact pour la prochaine édition');
  assert.match(apres['/portimao'], /id="programme"/, 'le programme reste lisible');
  assert.match(apres['/portimao'], /fs-bientot">Ended/);
  assert.doesNotMatch(apres['/portimao'], /Get single tickets|class="fs-fomo"/, '« billets à l’unité » et « This year, be… » s’en vont');
  assert.match(apres['/portimao'], /href="#programme">See the programme/);
});

test('voyage : passé après son dernier jour, rangé avec les voyages passés', () => {
  assert.ok(avant.voyages.every(v => v.endsWith('interet') || v.endsWith('en_vente') || v.endsWith('passe') || v.endsWith('complet')));
  assert.deepEqual(apres.voyages.filter(v => v.slice(0, 10) < '2027-06-15' && !v.endsWith('passe')), []);
  assert.doesNotMatch(apres['/jamaica'], /data-cible="2027-04-21/);
  assert.match(avant['/jamaica'], /data-cible="2027-04-21/);
  assert.match(avant['/jamaica'], /id="prix"/);
  assert.doesNotMatch(apres['/jamaica'], /id="prix"|href="#prix"/, 'plus de prix pour un voyage terminé');
  assert.match(avant['/trips'], /class="vs-px"/);
  assert.doesNotMatch(apres['/trips'], /class="vs-px"/);
});

test('page d’une soirée finie : « Ended », plus de prix, de « pas encore en vente », de semaine ni d’invitation d’amis', () => {
  assert.match(avant.landing, /id="tickets"/);
  assert.match(avant.landing, /id="amis"/);
  for (const r of [/id="tickets"/, /id="amis"/, /id="semaine"/, /class="ld-from"/, /class="ld-fomo"/, /Apple Pay/, /schema\.org\/InStock/]) assert.doesNotMatch(apres.landing, r);
  assert.match(apres.landing, /class="ld-fini">Ended/);
  assert.match(apres.landing, /data-mk-ev="event_notify"/, 'on garde le contact');
  assert.match(apres.landing, /id="infos"/);
});

test('cartes « Next event » et fenêtre de sortie : la prochaine destination prend la place', () => {
  assert.match(avant.cible.lien, /portimao/);
  assert.match(pendant.cible.lien, /portimao/);
  assert.ok((apres.cible.fin || apres.cible.debut) >= '2027-06-16', apres.cible.titre);
  assert.doesNotMatch(apres.cible.lieu + apres.cible.photo_alt, /Portim/, 'le lieu suit la nouvelle destination');
  assert.doesNotMatch(loin['/sign-up'], /class="fo-ev"/, 'plus rien à venir : pas de carte');
  assert.ok(!(apres.sortie.suggestions || []).some(x => /portimao/.test(x.href)), 'plus proposée en partant');
});

test('cache : la page gardée en mémoire expire au moment où elle se ferme', async () => {
  const { cacheCdn } = await import('../netlify/functions/page.mjs');
  const duree = quand => Number(/s-maxage=(\d+)/.exec(cacheCdn({ debut: '2027-06-05', fin: '2027-06-13' }, Date.parse(quand)))[1]);
  assert.equal(duree('2027-06-13T12:00:00Z'), 12 * 3600, 'accueil : lendemain du dernier jour');
  assert.equal(duree('2027-06-14T12:00:00Z'), 12 * 3600, 'destination : fermée un jour plus tard');
  assert.equal(avant.sortie.fin, '2027-06-13', 'fenêtre de sortie : sa date compte aussi');
});
