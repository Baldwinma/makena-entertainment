// Taux de change : un taux absurde ou absent du service en ligne ne fixe jamais un prix (repli sur le taux de secours).
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

test('taux en ligne aberrant (EUR à 0,01) ou manquant : remplacé par le taux de secours, les autres gardés', async () => {
  const vrai = globalThis.fetch; const err = console.error; console.error = () => {};
  globalThis.fetch = async () => new Response(JSON.stringify({ result: 'success', rates: { USD: 1, EUR: 0.01, GBP: 0.8, CAD: 'x' } }));
  try {
    const { fetchRates, convertCents, FALLBACK } = require('../netlify/functions/lib/currency.js');
    const taux = await fetchRates();
    assert.equal(taux.EUR, FALLBACK.EUR);
    assert.equal(taux.CAD, FALLBACK.CAD);
    assert.equal(taux.CHF, FALLBACK.CHF);
    assert.equal(taux.GBP, 0.8);
    assert.equal(convertCents(100000, 'EUR', taux), Math.round(100000 * FALLBACK.EUR));
  } finally { globalThis.fetch = vrai; console.error = err; }
});
