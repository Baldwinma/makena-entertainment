// Propositions du panier quand la destination est en vente mais que ses pages soirée restent en annonce :
// les soirées se vendent alors par le programme de la destination, elles doivent aussi être proposées dans le panier.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chargerOffres } from '../netlify/functions/lib/site/contenu.mjs';

const MAINTENANT = new Date('2026-12-11T12:00:00Z');
const portimao = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url), 'utf8'));
const lecteur = festival => async k => (k === 'site:page:en:portimao' ? JSON.stringify({ ...portimao, ...festival }) : null);

test('destination en vente, soirées en annonce : soirées du programme proposées (lien vers la soirée, sans doublon)', async () => {
  const o = await chargerOffres(lecteur({ statut: 'en_vente', ouverture: '' }), { maintenant: MAINTENANT });
  const w = o.soirees.find(s => s.id === 'pt27_welcome_party');
  assert.ok(w, 'Welcome Party proposée');
  assert.equal(w.groupe, '/portimao'); assert.equal(w.devise, 'eur'); assert.ok(w.prix > 0); assert.match(w.quand, /Jun/);
  assert.ok(w.href.startsWith('/'));
  assert.ok(o.soirees.length >= 10);
  const ids = o.soirees.map(s => s.id); assert.equal(new Set(ids).size, ids.length, 'sans doublon');
});

test('destination en annonce ou ventes pas encore ouvertes : aucune soirée du programme proposée', async () => {
  for (const f of [{ statut: 'annonce' }, { statut: 'en_vente', ouverture: '2027-03-01' }]) {
    const o = await chargerOffres(lecteur(f), { maintenant: MAINTENANT });
    assert.equal(o.soirees.filter(s => s.groupe === '/portimao').length, 0, JSON.stringify(f));
  }
});
