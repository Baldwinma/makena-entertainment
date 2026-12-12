// Formulaires publics : un texte démesuré est refusé avant d'atteindre la base ou une boîte e-mail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';
const require = createRequire(import.meta.url);
process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
const long = n => 'a'.repeat(n);
const AMB = { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', phone: '+12025550100', city: 'DC', why: 'I love the events and my community.', instagram: 'ada' };
const VOY = { firstName: 'Ada', lastName: 'L', email: 'ada@example.com', phone: '+12025550100', country: 'US', guests: '2', trip: 'punta-cana' };

async function poster(f, corps, table) {
  const base = fausseBase({ [table]: [] }); utiliserBase(base);
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('{}');
  const err = console.error; console.error = () => {};
  try { return { r: await require(`../netlify/functions/${f}.js`).handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(corps) }), lignes: base.tables[table] }; }
  finally { globalThis.fetch = vrai; console.error = err; }
}

for (const [champ, n] of [['why', 5001], ['firstName', 101], ['email', 255], ['city', 101], ['instagram', 101], ['howHeard', 501]]) {
  test(`candidature ambassadeur : ${champ} trop long → 400, rien d’enregistré`, async () => {
    const valeur = champ === 'email' ? long(n - 12) + '@example.com' : long(n);
    const { r, lignes } = await poster('ambassador-apply', { ...AMB, [champ]: valeur }, 'ambassador_applications');
    assert.equal(r.statusCode, 400); assert.equal(lignes.length, 0);
  });
}

for (const [champ, n] of [['firstName', 101], ['phone', 41], ['country', 101], ['roomPreference', 201], ['guests', 11], ['trip', 101]]) {
  test(`intérêt voyage : ${champ} trop long → 400, rien d’enregistré`, async () => {
    const { r, lignes } = await poster('trip-interest', { ...VOY, [champ]: long(n) }, 'trip_interests');
    assert.equal(r.statusCode, 400); assert.equal(lignes.length, 0);
  });
}

test('valeurs normales : toujours acceptées', async () => {
  assert.equal((await poster('trip-interest', VOY, 'trip_interests')).r.statusCode, 200);
});
