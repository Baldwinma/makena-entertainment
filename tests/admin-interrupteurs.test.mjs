// Admin : tout réglage « activer / désactiver » est un interrupteur on/off (role="switch") ; les listes de choix gardent leurs cases.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const lire = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('champ booléen des pages et réglages : interrupteur, libellé à gauche', () => {
  const s = lire('assets/admin/formulaire.js');
  assert.match(s, /c\.type === 'booleen'\) input = el\('input', \{ \.\.\.commun, type: 'checkbox', role: 'switch' \}\)/);
  assert.match(s, /mka-case mka-case--switch' \}, libelle, input\)/);
});

test('codes promo, e-mails du paiement en plusieurs fois, tuiles des ventes : interrupteurs', () => {
  assert.match(lire('assets/admin/codes-promo-fiche.js'), /role: 'switch', id: 'cp-actif'/);
  assert.match(lire('assets/admin/codes-promo-fiche.js'), /role: 'switch', id: 'cp-pass'/);
  assert.match(lire('assets/admin/billets-fois.js'), /role: 'switch', 'data-fp-email'/);
  assert.match(lire('assets/admin/ventes-filtres.js'), /role: 'switch', id: id \+ '-v'/);
});

test('style commun : piste 46×28, rond blanc, couleur d’accent quand allumé, mouvement réduit respecté', () => {
  const c = lire('assets/admin/admin.css');
  assert.match(c, /\.mka input\[type=checkbox\]\[role=switch\]\{appearance:none;[^}]*width:46px;height:28px/);
  assert.match(c, /\[role=switch\]:checked\{background:var\(--accent\)\}/);
  assert.match(c, /prefers-reduced-motion:reduce\)\{\.mka input\[type=checkbox\]\[role=switch\]/);
});
