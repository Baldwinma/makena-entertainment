#!/usr/bin/env node
/* Amorçage : copie dans Supabase (app_settings) chaque page du code qui n'y a pas encore sa ligne, ainsi que
   l'index des pages s'il manque. Une ligne existante n'est jamais touchée (on conflict do nothing).
   Usage : node outils/site/amorcage.mjs > docs/supabase/amorcage-pages.sql */
import { DEFAUTS, INDEX } from '../../netlify/functions/lib/site/defauts.gen.mjs';
import { cle } from '../../netlify/functions/lib/site/contenu.mjs';

const ETIQUETTE = '$amorce$';

function litteral(texte) {
  if (texte.includes(ETIQUETTE)) throw new Error(`contenu contenant ${ETIQUETTE}`);
  return `${ETIQUETTE}${texte}${ETIQUETTE}`;
}

export function lignes() {
  return [
    [cle.index, INDEX],
    ...Object.keys(DEFAUTS).sort().map(id => [cle.page('en', id), DEFAUTS[id]]),
  ];
}

export function sqlAmorcage() {
  const valeurs = lignes().map(([k, v]) => `  (${litteral(k)}, ${litteral(JSON.stringify(v))}, now(), 'amorcage')`);
  return [
    '-- Amorçage : chaque page du site lue depuis Supabase.',
    '-- Ajoute la ligne de chaque page qui n\'en a pas encore (contenu actuel du code), et l\'index des pages s\'il manque.',
    '-- Une ligne déjà présente n\'est jamais modifiée. Ne crée ni ne modifie aucune table. Peut être relancé sans risque.',
    '-- Le résultat liste les lignes ajoutées (vide si tout était déjà là).',
    'with ajout as (',
    '  insert into app_settings (key, value, updated_at, updated_by) values',
    valeurs.join(',\n'),
    '  on conflict (key) do nothing',
    '  returning key',
    ')',
    'select key as ligne_ajoutee from ajout order by key;',
    '',
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) process.stdout.write(sqlAmorcage());
