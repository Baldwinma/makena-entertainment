// Historique : chaque publication garde la version précédente (10 au plus, la plus récente d'abord) ;
// « Rétablir » remet une ancienne version dans le brouillon, à relire avant de republier.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { DEFAUTS } from '../netlify/functions/lib/site/defauts.gen.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';

const JETON = createAdminToken('lea');
const appel = (base, corps, query = '', jeton = JETON) => traiter(new Request('https://x/a' + query, {
  method: corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + jeton }, body: corps ? JSON.stringify(corps) : undefined,
}), { base, purger: async () => true }).then(async r => ({ statut: r.status, corps: await r.json() }));

async function publier(base, titre) {
  const v = base.m.get('site:page:en:privacy')?.updated_at ?? null;
  const r = await appel(base, { action: 'publier', id: 'privacy', contenu: { ...DEFAUTS.privacy, titre }, version: v });
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
}

test('publier garde la version précédente ; 10 au plus ; liste sans les contenus', async () => {
  const base = baseMemoire();
  await publier(base, 'V1');
  let h = await appel(base, null, '?action=historique&id=privacy');
  assert.equal(h.statut, 200);
  assert.equal(h.corps.versions.length, 1);
  assert.equal(h.corps.versions[0].par, null, 'première publication : la version d’origine du dépôt est gardée');
  for (let i = 2; i <= 13; i++) await publier(base, 'V' + i);
  h = await appel(base, null, '?action=historique&id=privacy');
  assert.equal(h.corps.versions.length, 10);
  assert.equal(h.corps.versions[0].titre, 'V12', 'la plus récente d’abord');
  assert.equal(h.corps.versions[9].titre, 'V3');
  assert.equal(h.corps.versions[0].par, 'lea');
  assert.ok(h.corps.versions[0].le);
  assert.ok(!('contenu' in h.corps.versions[0]));
});

test('rétablir une version : elle devient le brouillon, la page en ligne ne change pas', async () => {
  const base = baseMemoire();
  await publier(base, 'Ancien');
  await publier(base, 'Actuel');
  const r = await appel(base, { action: 'restaurer', id: 'privacy', n: 0, version: null });
  assert.equal(r.statut, 200);
  assert.equal(JSON.parse(base.m.get('site:brouillon:en:privacy').value).titre, 'Ancien');
  assert.equal(JSON.parse(base.m.get('site:page:en:privacy').value).titre, 'Actuel');
  assert.equal((await appel(base, { action: 'restaurer', id: 'privacy', n: 7, version: null })).statut, 404);
  assert.equal((await appel(base, { action: 'restaurer', id: 'privacy', n: 0, version: 'vieille' })).statut, 409);
});

test('l’accueil ne voit pas l’historique', async () => {
  const base = baseMemoire();
  base.m.set('site:comptes', { value: JSON.stringify([{ nom: 'kofi', role: 'accueil', hash: 'scrypt$a$b' }]), updated_at: 'v', updated_by: 'x' });
  const ac = createAdminToken('kofi', { role: 'accueil', src: 'compte' });
  assert.equal((await appel(base, null, '?action=historique&id=privacy', ac)).statut, 403);
});

test('dans l’éditeur : ouvrir « Versions précédentes », remettre une version dans le brouillon', async () => {
  const { serveur, chromium } = await import('./aide.mjs');
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const srv = await serveur(), b = await chromium.launch();
  try {
    const base = baseMemoire();
    await publier(base, 'Ancien titre');
    await publier(base, 'Titre actuel');
    for (const largeur of [375, 1280]) {
      const p = await ouvrirAdmin(b, srv, { base, largeur });
      await p.goto(srv.url + '/admin#/page/privacy');
      await p.waitForSelector('[data-ad-historique]');
      await p.click('[data-ad-historique] summary');
      await p.waitForSelector('[data-version="0"]');
      assert.match(await p.textContent('[data-version="0"]'), /Ancien titre/);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (largeur === 1280) {
        await p.click('[data-version="0"] button');
        await p.click('[data-pg-confirmer] [data-pg-oui]');
        await p.waitForFunction(() => /brouillon|draft/i.test(document.querySelector('[data-ad-etat]').textContent));
        assert.equal(JSON.parse(base.m.get('site:brouillon:en:privacy').value).titre, 'Ancien titre');
      }
      assert.deepEqual(p.errs, []);
      await p.context().close();
    }
  } finally { await b.close(); srv.close(); }
});
