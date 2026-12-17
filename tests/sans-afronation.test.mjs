// Le nom « Afro Nation » ne doit jamais apparaître dans nos contenus visibles.
// Seules les adresses (anciens liens redirigés) peuvent encore le porter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const NOM = /afro ?nation/i;
const ADRESSES = new Set(['lien', 'anciens', 'id', 'chemin', 'href', 'slug', 'page', 'url', 'src']);

test('aucune page du dépôt ne montre le nom Afro Nation', () => {
  const trouves = [];
  for (const f of fs.readdirSync('donnees/pages').filter(f => f.endsWith('.json'))) {
    const fouiller = (v, cle) => {
      if (typeof v === 'string') { if (!ADRESSES.has(cle) && NOM.test(v)) trouves.push(`${f} [${cle}] ${v.slice(0, 60)}`); }
      else if (Array.isArray(v)) v.forEach(x => fouiller(x, cle));
      else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => fouiller(x, k));
    };
    fouiller(JSON.parse(fs.readFileSync(`donnees/pages/${f}`, 'utf8')), '');
  }
  assert.deepEqual(trouves, []);
});

test('billets, 404 et modèles ne montrent pas le nom Afro Nation', () => {
  for (const f of ['netlify/functions/lib/ticket-catalog.js', '404.html', 'netlify/functions/lib/site/modeles/festival.mjs', 'netlify/functions/lib/site/textes.mjs']) {
    const lignes = fs.readFileSync(f, 'utf8').split('\n').filter(l => NOM.test(l) && !/\/afronation/i.test(l));
    assert.deepEqual(lignes, [], f);
  }
});

test('les descriptions longues des soirées 2027 ont au moins cinq paragraphes', () => {
  for (const f of fs.readdirSync('donnees/pages').filter(f => f.startsWith('portimao-2027-'))) {
    const p = JSON.parse(fs.readFileSync(`donnees/pages/${f}`, 'utf8'));
    assert.ok(p.texte.split(/\n\s*\n/).length >= 5, f);
  }
});
