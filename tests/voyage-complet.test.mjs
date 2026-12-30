// Group trip en une fois : une saisie → page du voyage, page de réservation et séjour vendu, tous d'accord ; brouillons d'abord.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { lireSaisie, codeSejour } from '../netlify/functions/lib/site/voyage-complet.mjs';
import page from '../netlify/functions/page.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';

const trips = createRequire(import.meta.url)('../netlify/functions/lib/trips.js');
const an = new Date().getUTCFullYear() + 1;
const SAISIE = { nom: 'Ghana', accroche: 'A week in Accra with the crew.', lieu: 'Accra', pays: 'Ghana', debut: `${an}-05-10`, fin: `${an}-05-15`, whatsapp: 'https://chat.whatsapp.com/x1',
  chambres: [{ nom: 'Double share', personnes: '2', prix: '900' }, { nom: 'Single room', personnes: 1, prix: 1500 }, { nom: '', personnes: 3, prix: '' }], programme: 'Arrival: Check-in and welcome drinks.\nBoat party: A day on the water.', inclus: '5 nights\nBoat party', non_inclus: 'Flights' };
const VENTE = { acompte: '250', solde_avant: `${an}-04-01` };
const appel = async (base, corps) => { const r = await traiter(new Request('https://x/a', { method: corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify(corps) }), { base, purger: async () => true }); return { statut: r.status, corps: await r.json() }; };
const lireVal = (base, k) => JSON.parse(base.m.get(k)?.value || 'null');
const servir = async (base, chemin) => { trips.appliquerSejours(lireVal(base, 'site:sejours')); const r = await page(new Request('https://makenaevents.com' + chemin), {}, async k => (await base.lire(k))?.value ?? null); return { statut: r.status, html: await r.text() }; };
const publier = async (base, id) => { const b = base.m.get('site:brouillon:en:' + id); return appel(base, { action: 'publier', id, contenu: JSON.parse(b.value), version: base.m.get('site:page:en:' + id)?.updated_at ?? null, versionBrouillon: b.updated_at }); };
before(() => trips.oublierSejours());

test('liste d’intérêt : la page seule, prix estimés, dates du programme calculées, aucun séjour payable', async () => {
  const base = baseMemoire(), r = await appel(base, { action: 'voyage', ...SAISIE });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.chemin, `/ghana-${an}`); assert.equal(r.corps.reservation, null);
  assert.ok(!base.m.has('site:sejours'));
  const c = lireVal(base, `site:brouillon:en:ghana-${an}`);
  assert.equal(c.statut, 'interet'); assert.equal(c.duree, '6 days, 5 nights'); assert.equal(c.code_pays, 'GH');
  assert.deepEqual(c.tarifs.liste.map(x => [x.valeur, x.prix, x.vedette]), [['doubleshare', '~$900', false], ['singleroom', '~$1,500', false]]);
  assert.deepEqual(c.programme.map(x => x.quand), ['May 10', 'May 11']);
  assert.equal((await servir(base, `/ghana-${an}`)).statut, 404, 'brouillon');
  assert.equal((await publier(base, `ghana-${an}`)).statut, 200);
  const h = (await servir(base, `/ghana-${an}`)).html;
  assert.match(h, /Put me on the list/); assert.match(h, /~\$900/); assert.doesNotMatch(h, /data-sejour=/);
});

test('réservation tout de suite : publier le voyage met aussi la réservation en ligne ; page, réservation et séjour ont les mêmes montants', async () => {
  const base = baseMemoire(), r = await appel(base, { action: 'voyage-vente', ...SAISIE, ...VENTE });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  const id = `ghana-${an}`; assert.equal(r.corps.code, 'GH' + an); assert.equal(r.corps.reservation, id + '-booking');
  const s = lireVal(base, 'site:sejours').sejours;
  assert.ok(s.some(x => x.code === 'PC2026') && s.some(x => x.code === 'AS2027'), 'séjours en place gardés');
  assert.deepEqual(s.at(-1).chambres.map(x => [x.id, x.prix, x.personnes]), [['doubleshare', 900, null], ['singleroom', 1500, 1]]);
  assert.equal(s.at(-1).page_retour, id + '-booking'); assert.equal(s.at(-1).fin, `${an}-05-15`);
  assert.equal((await publier(base, id)).statut, 200);
  const v = await servir(base, '/' + id), b = await servir(base, `/${id}-booking`);
  assert.equal(v.statut, 200); assert.equal(b.statut, 200, 'réservation en ligne avec le voyage');
  assert.match(v.html, /data-sejour='\{/); assert.match(v.html, new RegExp(`"vers":"/${id}-booking"`)); assert.match(v.html, /href="#book"/); assert.match(v.html, /id="book"/);
  assert.doesNotMatch(v.html, /id="interet"/, 'plus de liste d’intérêt quand on peut réserver');
  assert.match(b.html, /\$250(\.00)?[^<]*deposit/i); assert.match(b.html, /"prix":90000,"acompte":25000,"solde":65000/);
  trips.oublierSejours();
});

test('page de réservation à corriger : le voyage n’est pas publié et le dit', async () => {
  const base = baseMemoire(); await appel(base, { action: 'voyage-vente', ...SAISIE, ...VENTE });
  const id = `ghana-${an}`, k = `site:brouillon:en:${id}-booking`, l = base.m.get(k);
  base.m.set(k, { ...l, value: JSON.stringify({ ...JSON.parse(l.value), conditions: '' }) });
  const r = await publier(base, id);
  assert.equal(r.statut, 400); assert.equal(r.corps.erreurs[0].code, 'reservation');
  assert.equal((await servir(base, '/' + id)).statut, 404);
  trips.oublierSejours();
});

test('voyage déjà en liste d’intérêt : « Ouvrir les réservations » garde ses textes, rien ne change en ligne avant de publier', async () => {
  const base = baseMemoire();
  await appel(base, { action: 'voyage', ...SAISIE }); const id = `ghana-${an}`; await publier(base, id);
  const chambres = [{ id: 'doubleshare', nom: 'Double share', personnes: 2, prix: 950 }];
  const r = await appel(base, { action: 'voyage-vente', id, chambres, ...VENTE, whatsapp: '' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.match((await servir(base, '/' + id)).html, /Put me on the list/, 'en ligne : inchangé');
  const c = lireVal(base, 'site:brouillon:en:' + id);
  assert.equal(c.accroche, SAISIE.accroche); assert.equal(c.statut, 'en_vente'); assert.equal(c.tarifs.titre, 'Pick your room.'); assert.deepEqual(c.tarifs.liste.map(x => x.prix), ['$950']);
  assert.equal((await appel(base, { action: 'voyage-vente', id, chambres, ...VENTE })).corps.erreur, 'statut', 'jamais deux fois');
  assert.equal((await publier(base, id)).statut, 200);
  assert.match((await servir(base, '/' + id)).html, /data-sejour=/);
  trips.oublierSejours();
});

test('saisie refusée : chaque champ dit pourquoi, rien n’est écrit', async () => {
  const cas = [[{ nom: '' }, 'nom'], [{ debut: '2020-01-01' }, 'debut'], [{ fin: SAISIE.debut }, 'fin'], [{ chambres: [] }, 'chambres'], [{ chambres: [{ nom: 'X', personnes: 11, prix: 900 }] }, 'chambres'], [{ acompte: 900 }, 'acompte'], [{ acompte: '' }, 'acompte'],
    [{ solde_avant: SAISIE.debut }, 'solde_avant'], [{ programme: 'sans deux points' }, 'programme'], [{ programme: Array(9).fill('A: b').join('\n') }, 'programme'], [{ whatsapp: 'javascript:alert(1)' }, 'whatsapp'], [{ inclus: 'x'.repeat(81) }, 'inclus']];
  for (const [modif, champ] of cas) {
    const base = baseMemoire(), r = await appel(base, { action: 'voyage-vente', ...SAISIE, ...VENTE, ...modif });
    assert.equal(r.statut, 400, champ); assert.deepEqual(Object.keys(r.corps.erreurs), [champ]); assert.ok(r.corps.erreurs[champ].fr && r.corps.erreurs[champ].en);
    assert.equal(base.m.size, 0);
  }
});

test('codes uniques : séjours, chambres et adresses', async () => {
  assert.equal(codeSejour('Punta Cana', '2026', ['PU2026']), 'PUB2026');
  assert.deepEqual(lireSaisie({ ...SAISIE, chambres: [{ nom: 'Room', personnes: 2, prix: 1 }, { nom: 'Room!', personnes: 2, prix: 1 }, { nom: '房間', personnes: 2, prix: 1 }] }).s.chambres.map(c => c.id), ['room', 'room2', 'room3']);
  const base = baseMemoire(); await appel(base, { action: 'voyage', ...SAISIE });
  assert.equal((await appel(base, { action: 'voyage', ...SAISIE })).corps.chemin, `/ghana-${an}-2`);
});
