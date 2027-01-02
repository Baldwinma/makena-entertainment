// Réglages : bouton « Vider le cache ». Purge tout le site (étiquette « site ») sans toucher aucune donnée.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

async function appel(corps, { purger } = {}) {
  const { createAdminToken, baseMemoire } = await import('./aide-admin.mjs');
  const { traiter } = await import('../netlify/functions/lib/site/admin.mjs');
  const base = baseMemoire();
  const avant = JSON.stringify([...base.m]);
  const purges = [];
  const r = await traiter(new Request('http://x/.netlify/functions/admin-site', {
    method: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify(corps),
  }), { base, purger: purger || (async t => { purges.push(...t); return true; }) });
  return { statut: r.status, corps: await r.json(), purges, inchange: avant === JSON.stringify([...base.m]) };
}

test('vider le cache : purge l\'étiquette site, aucune donnée écrite', async () => {
  const r = await appel({ action: 'vider-cache' });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual(r.purges, ['site']);
  assert.equal(r.corps.purge, true);
  assert.ok(r.inchange);
});

test('vider le cache : échec de la purge signalé (purge: false), jamais d\'erreur 500', async () => {
  const r = await appel({ action: 'vider-cache' }, { purger: async () => { throw new Error('réseau'); } });
  assert.equal(r.statut, 200);
  assert.equal(r.corps.purge, false);
});

test('Réglages : bouton « Vider le cache » relié à l\'action', () => {
  const js = readFileSync(new URL('../assets/admin/reglages-outils.js', import.meta.url), 'utf8');
  assert.match(js, /data-rg-vider-cache/);
  assert.match(js, /action: 'vider-cache'/);
  const i18n = readFileSync(new URL('../assets/admin/i18n.js', import.meta.url), 'utf8');
  assert.match(i18n, /vc_bouton: \['Vider le cache'/);
});

test('Réglages : clic sur « Vider le cache » → message de confirmation, sans débordement à 375 px', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(); const nav = await chromium.launch();
  try {
    for (const largeur of [1280, 375]) {
      const p = await ouvrirAdmin(nav, srv, { largeur });
      await p.goto(srv.url + '/admin#/reglages/outils');
      await p.waitForSelector('[data-rg-vider-cache]');
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
      if (process.env.CAPTURES) await p.screenshot({ path: `${process.env.CAPTURES}/vider-cache-${largeur}.png` });
      await p.click('[data-rg-vider-cache]');
      await p.waitForFunction(() => /cache/i.test(document.body.innerText.match(/Cache vidé|cache n’a pas pu/)?.[0] || ''));
      await p.close();
    }
  } finally { await nav.close(); await srv.close(); }
});
