// Date limite des releases : valeur refusée si elle est fausse, et propositions du panier renouvelées à la prochaine date.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { REGLAGES } from '../netlify/functions/lib/site/reglages.mjs';
import offres from '../netlify/functions/offres.mjs';
import * as calc from '../assets/admin/billets-fin-calc.js';
const fins = createRequire(import.meta.url)('../netlify/functions/lib/fin-releases.js');
const C = { destination: 'portimao', release: 'Community Release', actif: true, date: '2027-01-31', billets: ['a'], paliers: ['a--tier_1'] }, P = { billet: 'a', palier: 'tier_1', mode: 'date', date: '2027-02-01' };
const champs = c => REGLAGES.fin_releases.erreurs(c).map(e => e.champ);

test('contrôles : date obligatoire si active, pas de doublon', () => {
  assert.deepEqual(champs({ communs: [C], propres: [P] }), []);
  assert.deepEqual(champs({ communs: [{ ...C, date: null }], propres: [{ ...P, date: null }] }), ['communs[0].date', 'propres[0].date']);
  assert.deepEqual(champs({ communs: [{ ...C, actif: false, date: null }], propres: [{ ...P, mode: 'aucune', date: null }] }), []);
  assert.deepEqual(champs({ communs: [C, { ...C, release: 'community release ' }], propres: [P, P] }), ['communs[1].release', 'propres[1].palier']);
});

test('admin : une release renommée garde sa date, et l’enregistrement note son nouveau nom', () => {
  const billets = [{ id: 'a', phases: [{ id: 'tier_1', nom: 'Friends Release' }, { id: 'tier_2', nom: 'Early Bird' }] }], c = { communs: [C], propres: [] };
  assert.equal(calc.finDe(c, 'portimao', 'a', billets[0].phases[0]), '2027-01-31');
  const [r] = calc.releasesDe(billets), n = calc.avecCommuns(c, 'portimao', billets, [{ release: r.nom, actif: true, date: C.date, paliers: r.paliers }]);
  assert.deepEqual(n.communs, [{ ...C, release: 'Friends Release' }]);
});

test('fonctions de vente : une page lue juste après ne remet pas une valeur plus ancienne', async () => {
  const { chargerFins } = await import('../netlify/functions/lib/site/contenu.mjs');
  let lues = 0;
  const lire = async () => { lues++; return null; }, tiers = [{ id: 'tier_1', name: 'Community Release', capacity: 9 }, { id: 'tier_2', name: 'B', capacity: 9 }];
  fins.definir({ communs: [C], propres: [] }); fins.noterDirecte();
  await chargerFins(lire);
  assert.deepEqual([lues, fins.finDe('a', tiers[0])], [0, '2027-01-31']);
  fins.noterDirecte(-Infinity);
  await chargerFins(lire);
  assert.deepEqual([lues, fins.finDe('a', tiers[0])], [4, null]);
});

test('panier : les propositions expirent à la date limite', async () => {
  const jour = new Date().toISOString().slice(0, 10), v = JSON.stringify({ communs: [{ ...C, date: jour, billets: ['pt27_welcome_party'] }], propres: [] });
  const cache = async d => (await offres(null, null, async k => (d && k === fins.CLE ? v : null))).headers.get('netlify-cdn-cache-control');
  assert.match(await cache(false), /s-maxage=3600/);
  assert.match(await cache(true), /stale-while-revalidate=60$/);
  fins.definir(null);
});
