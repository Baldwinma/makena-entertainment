// Admin légère à l'ouverture : chaque écran est un module chargé quand on l'ouvre, sous une adresse gardée par le navigateur.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { serveur, chromium, RACINE } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { graphe, pageAdmin } from '../outils/site/admin-versions.mjs';

const lire = f => readFileSync(RACINE + f, 'utf8');
const MODULES = readdirSync(RACINE + 'assets/admin').filter(f => f.endsWith('.js'));
const json = c => r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(c) });

test('menu seul au départ : aucun écran dans les imports directs de admin.js', () => {
  const l = graphe('admin.js');
  for (const e of ['ventes.js', 'billets.js', 'scan.js', 'reglages.js', 'voyages.js', 'codes-promo.js', 'ambassadeurs.js']) assert.ok(!l.includes(e), e);
});

test('chaque texte utilisé par un module est défini dans ce qui est chargé avec lui', () => {
  const definis = f => new Set([...lire('assets/admin/' + f).matchAll(/(?:^|[\s{,])([a-z][a-z0-9_]*): \[/gm)].map(m => m[1]));
  /* un module chargé à la demande ne compte que sur le noyau, ses imports, et l'écran Ventes pour ses propres onglets */
  const entrees = MODULES.flatMap(f => [...lire('assets/admin/' + f).matchAll(/import\('\.\/([^']+)'\)/g)].map(m => [m[1], f]));
  assert.ok(entrees.length >= 14);
  const manque = [];
  for (const [f, parent] of [['admin.js', 'admin.js'], ...entrees]) {
    const modules = [...new Set([...graphe('admin.js'), ...graphe(parent), ...graphe(f)])];
    const connus = new Set(modules.flatMap(x => [...definis(x)]));
    for (const x of modules) for (const m of lire('assets/admin/' + x).matchAll(/\bt\('([a-z0-9_]+)'/g)) if (!connus.has(m[1]) && !/_$/.test(m[1])) manque.push(`${x} : ${m[1]}`);
  }
  assert.deepEqual([...new Set(manque)], []);
});

test('admin/index.html à jour : adresse versionnée et modules du départ annoncés', () => {
  assert.equal(lire('admin/index.html'), pageAdmin(lire('admin/index.html')), 'lancer node outils/site/genere.mjs');
  assert.match(lire('_redirects'), /^\/assets\/admin-v\/:version\/\* \/assets\/admin\/:splat 200$/m);
  assert.match(lire('_headers'), /\/assets\/admin-v\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/);
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });

test('ouvrir un écran charge son module ; un module introuvable donne un message et un bouton, pas une page vide', async () => {
  const p = await ouvrirAdmin(b, srv, { routes: { '**/avis.js': r => r.abort(), '**/.netlify/functions/admin-ambassadors*': json({ ambassadors: [] }) } });
  await p.waitForSelector('[data-ad-ligne="accueil"]');
  const charges = () => p.evaluate(() => performance.getEntriesByType('resource').map(r => new URL(r.name).pathname).filter(x => x.endsWith('.js')));
  assert.ok(!(await charges()).some(x => x.endsWith('/ambassadeurs.js')));
  await p.evaluate(() => { location.hash = '#/ambassadeurs'; });
  await p.waitForFunction(() => performance.getEntriesByType('resource').some(r => r.name.endsWith('/ambassadeurs.js')));
  const l = await charges();
  assert.ok(l.filter(x => /\/assets\/admin/.test(x)).every(x => x.startsWith('/assets/admin-v/')), 'une seule adresse par module');
  await p.evaluate(() => { location.hash = '#/avis'; });
  await p.waitForSelector('#mka-main [role="alert"]');
  assert.equal(await p.locator('#mka-main button').count(), 1);
  assert.deepEqual(p.errs, []);
});
