// Squelettes de chargement : l'admin montre des blocs à la forme du contenu (pas un texte « Chargement… »), annoncés aux lecteurs d'écran.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, serveur } from './aide.mjs';

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('squelette admin : formes liste, tuiles, grille ; role status + aria-busy + libellé', async () => {
  const p = await b.newPage();
  await p.goto(srv.url + '/404', { waitUntil: 'load' });
  const r = await p.evaluate(async u => {
    const { squelette } = await import(u);
    const f = x => { const s = squelette('Chargement…', x); return { role: s.getAttribute('role'), busy: s.getAttribute('aria-busy'), lib: s.getAttribute('aria-label'), lignes: s.querySelectorAll('.mka-sq-l').length, tuiles: s.querySelectorAll('.mka-sq-tu').length, cases: s.querySelectorAll('.mka-sq-c').length, texte: s.textContent }; };
    return { liste: f(), tuiles: f('tuiles'), grille: f('grille') };
  }, srv.url + '/assets/admin/dom.js');
  assert.deepEqual(r.liste, { role: 'status', busy: 'true', lib: 'Chargement…', lignes: 5, tuiles: 0, cases: 0, texte: '' });
  assert.equal(r.tuiles.tuiles, 4); assert.equal(r.tuiles.lignes, 4);
  assert.equal(r.grille.cases, 9);
  await p.close();
});

test('plus aucun écran admin ne pose le texte « Chargement… » seul pendant la lecture', () => {
  for (const f of ['admin', 'ambassadeurs', 'avis', 'billets', 'codes-promo', 'comptes', 'groupes', 'historique', 'images-ecran', 'images', 'listes', 'pages-fiche', 'reglages', 'scan', 'securite', 'ventes', 'voyages']) {
    const s = readFileSync(new URL(`../assets/admin/${f}.js`, import.meta.url), 'utf8');
    assert.doesNotMatch(s, /texte: t\('(ve_)?chargement'\)/, f);
  }
});

test('squelettes : pulsation seulement si le mouvement est permis', () => {
  for (const f of ['assets/admin/admin.css', 'assets/site/commande.css', 'assets/site/groupe.css']) {
    const s = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    const i = s.search(/animation:(mka-sq|cmd-sq|grp-sq)/);
    assert.ok(i > -1, f);
    assert.ok(s.lastIndexOf('prefers-reduced-motion:no-preference', i) > -1, f);
  }
});
