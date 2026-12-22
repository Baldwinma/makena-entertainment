// Passe « mobile natif » : clavier Android, majuscules des noms, pas de correction sur les pseudos, survols protégés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { rendu } from './aide.mjs';

const VIEWPORT = /name="viewport" content="[^"]*interactive-widget=resizes-content/;

test('viewport : le clavier réduit la page (pages rendues, 404, admin, afriskii-partner)', async () => {
  assert.match(await rendu('/'), VIEWPORT);
  for (const f of ['404.html', 'admin/index.html', 'afriskii-partner.html']) assert.match(readFileSync(f, 'utf8'), VIEWPORT, f);
});

test('prénom et nom : majuscule en début de mot ; Instagram : sans correction', async () => {
  const s = await rendu('/sign-up');
  assert.match(s, /name="firstName"[^>]*autocapitalize="words"/);
  assert.match(s, /name="lastName"[^>]*autocapitalize="words"/);
  const a = await rendu('/ambassador');
  assert.match(a, /name="instagram"[^>]*autocorrect="off"/);
});

test('aucun :hover hors @media (hover: hover) dans le CSS du site', () => {
  const dossiers = ['assets/site', 'assets/socle'];
  const fautes = [];
  for (const d of dossiers) for (const f of readdirSync(d).filter(x => x.endsWith('.css'))) {
    const css = readFileSync(`${d}/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const pile = []; let sel = '';
    for (const c of css) {
      if (c === '{') { pile.push(sel.trim()); sel = '';
        const s = pile.at(-1);
        if (/:hover(?!:active)/.test(s.replace(/:hover:active/g, '')) && !pile.some(p => /@media[^{]*hover\s*:\s*hover/.test(p))) fautes.push(`${f}: ${s.slice(0, 60)}`);
      } else if (c === '}') { pile.pop(); sel = ''; } else if (c === ';') sel = ''; else sel += c;
    }
  }
  assert.deepEqual(fautes, []);
});
