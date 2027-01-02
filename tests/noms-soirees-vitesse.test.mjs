// Noms des soirées (Ventes, Billets, Réglages, paiement, e-mails) : les pages en ligne lues en une requête,
// pas une requête Supabase par page (une centaine sur une fonction qui démarre).
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { nomsSoirees } = require('../netlify/functions/lib/noms-soirees.js');
const { oublierReglages } = require('../netlify/functions/lib/reglages-site.js');
const sunday = JSON.parse(readFileSync(new URL('../donnees/pages/portimao-2027-sunday-funday.json', import.meta.url), 'utf8'));

test('nomsSoirees : quelques requêtes seulement, nom renommé toujours lu', async () => {
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
  oublierReglages();
  const lignes = { 'site:page:en:portimao-2027-sunday-funday': { ...sunday, nom: 'Old School Music Party' } };
  const vues = [];
  const vrai = globalThis.fetch;
  globalThis.fetch = async url => {
    const u = decodeURIComponent(String(url)); vues.push(u);
    const like = /key=like\.([^*&]+)\*/.exec(u), eq = /key=eq\.([^&]+)/.exec(u);
    const rows = like ? Object.entries(lignes).filter(([k]) => k.startsWith(like[1])).map(([key, v]) => ({ key, value: JSON.stringify(v) }))
      : eq && lignes[eq[1]] ? [{ key: eq[1], value: JSON.stringify(lignes[eq[1]]) }] : [];
    return new Response(JSON.stringify(rows));
  };
  try {
    const noms = await nomsSoirees();
    assert.equal(noms.get(sunday.billet_id), 'Old School Music Party');
    assert.equal(vues.filter(u => u.includes('site:page:en:')).length, 1, 'pages en une requête');
    assert.ok(vues.length <= 6, `${vues.length} requêtes`);
  } finally { globalThis.fetch = vrai; oublierReglages(); }
});
