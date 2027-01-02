// Source des pubs : étiquettes UTM nettoyées, posées sur la session Stripe, gardées par le webhook, lues par l'admin.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../netlify/functions/lib/source-pub.js');

test('nettoyer : minuscules, caractères sûrs, 60 caractères au plus ; vide → null', () => {
  assert.deepEqual(S.nettoyer({ source: ' Instagram ', medium: 'Paid Social', campagne: 'welcome<script>' }), { source: 'instagram', medium: 'paid-social', campagne: 'welcomescript' });
  assert.deepEqual(S.nettoyer({ source: 'x'.repeat(90) }), { source: 'x'.repeat(60), medium: '', campagne: '' });
  assert.equal(S.nettoyer({ source: '' }), null);
  assert.equal(S.nettoyer(null), null);
  assert.equal(S.nettoyer('instagram'), null);
});

test('métadonnées Stripe aller-retour', () => {
  const meta = S.versMeta({ source: 'tiktok', medium: 'ads', campagne: 'pt27' });
  assert.deepEqual(meta, { src: 'tiktok', src_medium: 'ads', src_campagne: 'pt27' });
  assert.deepEqual(S.deMeta(meta), { source: 'tiktok', medium: 'ads', campagne: 'pt27' });
  assert.deepEqual(S.versMeta(null), {});
  assert.equal(S.deMeta({}), null);
});

test('noter : une ligne site:source:<session> ; sans source, rien', async () => {
  const lignes = [];
  const supabase = { from: () => ({ upsert: async l => { lignes.push(l); return { error: null }; } }) };
  await S.noter(supabase, { id: 'cs_1', metadata: { src: 'instagram', src_campagne: 'w' } });
  await S.noter(supabase, { id: 'cs_2', metadata: {} });
  assert.equal(lignes.length, 1);
  assert.equal(lignes[0].key, 'site:source:cs_1');
  assert.deepEqual(JSON.parse(lignes[0].value), { source: 'instagram', medium: '', campagne: 'w' });
});

test('parSession : lignes lues → Map session → source', () => {
  const m = S.parSession([{ key: 'site:source:cs_1', value: '{"source":"meta","medium":"","campagne":"x"}' }, { key: 'site:source:cs_2', value: 'casse' }]);
  assert.equal(m.get('cs_1').source, 'meta');
  assert.equal(m.has('cs_2'), false);
});
