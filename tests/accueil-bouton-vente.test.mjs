// Coming up : une carte en vente (« On sale ») ne garde pas un bouton d'annonce (« Get notified ») :
// il devient le texte de vente (Textes du site › Page d'accueil). Un texte de vente choisi (« See the events ») reste.
// Le texte de la carte vient de la page destination (carte.bouton).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rendu, enVente } from './aide.mjs';

const PORT = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url), 'utf8'));
const carte = (h, id) => { const m = h.match(new RegExp(`<div id="ev-${id}" class="rowb"( data-vente="(ok|prog)")?[\\s\\S]*?<span class="go">([^<]*)</span>`)); return m && { vente: m[2] || '', bouton: m[3] }; };
const avec = (texte, statut) => async k => {
  if (k !== 'site:page:en:portimao') return enVente(k);
  const base = JSON.parse((await enVente(k)) || JSON.stringify(PORT));
  return JSON.stringify({ ...base, carte: { ...(base.carte || {}), bouton: texte }, ...(statut ? { statut, ouverture: '' } : {}) });
};

test('en vente : « Get notified → » devient « Get tickets → » tout seul', async () => {
  const c = carte(await rendu('/', avec('Get notified →')), 'portimao');
  assert.equal(c.vente, 'ok'); assert.equal(c.bouton, 'Get tickets →');
});

test('en vente : un texte de vente choisi reste', async () => {
  assert.equal(carte(await rendu('/', avec('See the events →')), 'portimao').bouton, 'See the events →');
});

test('en annonce : « Get notified → » reste', async () => {
  const c = carte(await rendu('/', avec('Get notified →', 'annonce')), 'portimao');
  assert.notEqual(c.vente, 'ok'); assert.equal(c.bouton, 'Get notified →');
});
