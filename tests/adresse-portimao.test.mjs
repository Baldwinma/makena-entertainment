import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { chargerPage, ancienneAdresse } from '../netlify/functions/lib/site/contenu.mjs';

const sans = async () => null;

test('Portimão : la destination est servie à /portimao avec le même contenu', async () => {
  const r = await chargerPage({ chemin: '/portimao', lireReglage: sans, sansLiens: true });
  assert.ok(r, '/portimao doit répondre');
  assert.equal(r.page.id, 'portimao');
  assert.equal(r.contenu.ville, 'Portimão');
  assert.equal(await chargerPage({ chemin: '/afronation', lireReglage: sans, sansLiens: true }), null, '/afronation ne sert plus la page');
});

test('Portimão : /afronation (et son ancien .html) redirige vers /portimao', async () => {
  assert.equal(await ancienneAdresse('/afronation', sans), '/portimao');
  assert.equal(await ancienneAdresse('/afronation/', sans), '/portimao');
  const redirs = readFileSync(new URL('../_redirects', import.meta.url), 'utf8');
  assert.match(redirs, /^\/afronation\.html \/portimao 301$/m);
  assert.doesNotMatch(redirs, / \/afronation 301$/m);
});

test('Portimão : plus aucun lien interne vers /afronation dans les pages', () => {
  const dossier = new URL('../donnees/pages/', import.meta.url);
  const fautifs = readdirSync(dossier).filter(f => f.endsWith('.json')).filter(f => {
    const texte = readFileSync(new URL(f, dossier), 'utf8').replace(/"anciens":\s*\[[^\]]*\]/g, '');
    return /"\/afronation(?:[#?"])/.test(texte);
  });
  assert.deepEqual(fautifs, []);
});

test('Paris : la destination est servie à /paris, /fete-de-la-musique redirige', async () => {
  const r = await chargerPage({ chemin: '/paris', lireReglage: sans, sansLiens: true });
  assert.ok(r, '/paris doit répondre');
  assert.equal(r.page.id, 'paris');
  assert.equal(await chargerPage({ chemin: '/fete-de-la-musique', lireReglage: sans, sansLiens: true }), null);
  assert.equal(await ancienneAdresse('/fete-de-la-musique', sans), '/paris');
  const dossier = new URL('../donnees/pages/', import.meta.url);
  const fautifs = readdirSync(dossier).filter(f => f.endsWith('.json')).filter(f =>
    /"\/fete-de-la-musique(?:[#?"])/.test(readFileSync(new URL(f, dossier), 'utf8').replace(/"anciens":\s*\[[^\]]*\]/g, '')));
  assert.deepEqual(fautifs, []);
});
