// Aucun appel à un service externe (Resend, taux de change, Stripe) ne peut bloquer une fonction
// jusqu'à sa limite de durée : chacun a un délai maximal.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const RAC = new URL('../netlify/functions/', import.meta.url);
const fichiers = d => readdirSync(new URL(d, RAC), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? fichiers(d + e.name + '/') : /\.(m?js)$/.test(e.name) ? [d + e.name] : []);
const tous = fichiers('').filter(f => !/\.gen\.mjs$/.test(f));

test('chaque fetch vers Resend ou le service de taux porte un délai (signal)', () => {
  const fautifs = [];
  for (const f of tous) {
    const src = readFileSync(new URL(f, RAC), 'utf8');
    for (const m of src.matchAll(/fetch\(\s*['"`]https:\/\/(api\.resend\.com|open\.er-api\.com)[^)]*?(\{[\s\S]*?\}\s*\)|\))/g)) {
      if (!/signal\s*:/.test(m[0])) fautifs.push(f);
    }
  }
  assert.deepEqual(fautifs, []);
});

test('Stripe est toujours créé par lib/stripe.js (délai court et nouvelles tentatives)', () => {
  const fautifs = tous.filter(f => f !== 'lib/stripe.js' && /new Stripe\(/.test(readFileSync(new URL(f, RAC), 'utf8')));
  assert.deepEqual(fautifs, []);
  const src = readFileSync(new URL('lib/stripe.js', RAC), 'utf8');
  assert.match(src, /timeout:\s*\d{4,5}/);
  assert.match(src, /maxNetworkRetries:\s*[1-3]/);
});

test('taux de change : un service qui ne répond pas donne les taux de secours, vite', async () => {
  const avant = globalThis.fetch;
  globalThis.fetch = (u, o) => new Promise((ok, ko) => o && o.signal && o.signal.addEventListener('abort', () => ko(o.signal.reason)));
  try {
    const { fetchRates, FALLBACK } = require('../netlify/functions/lib/currency.js');
    const t0 = Date.now();
    const garde = setTimeout(() => {}, 7000); // le minuteur d'AbortSignal.timeout ne garde pas le processus en vie
    assert.deepEqual(await fetchRates(), FALLBACK);
    assert.ok(Date.now() - t0 < 6000);
    clearTimeout(garde);
  } finally { globalThis.fetch = avant; }
});
