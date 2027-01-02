import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Cartes du guide, message du groupe et FAQ repliable (PC) : en thème sombre,
// elles doivent se détacher du fond noir (même traitement que la carte Coming up).
const cas = [
  ['assets/site/guide.css', '.gd .gd-c'],
  ['assets/site/groupe.css', '.grp .grp-msg'],
  ['assets/festival/festival.css', '.fs-acc details'],
];

for (const [fichier, sel] of cas) {
  test(`thème sombre : ${sel} visible sur le fond noir`, () => {
    const css = readFileSync(fichier, 'utf8');
    for (const pre of ['html.mk[data-theme=dark]', 'html.mk:not([data-theme=light])']) {
      const re = new RegExp(pre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^{]*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^{]*\\{[^}]*background:#1C1A18', 'i');
      assert.match(css, re, `${fichier} : ${pre} ${sel}`);
    }
  });
}
