// Pass en annonce : carte VIP sombre « Get notified » ; le clic ouvre le formulaire Join the list dans une feuille qui monte du bas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODELES } from '../netlify/functions/lib/site/modeles/index.mjs';
import { completer } from '../netlify/functions/lib/site/champs.mjs';
import { serveur, chromium, horsLigne, enAnnonce } from './aide.mjs';

const P = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url)));
const F = MODELES.festival;
const ctx = { base: 'https://makenaevents.com', url: 'https://makenaevents.com/portimao', page: { chemin: '/portimao' }, marque: { nom: 'Makena', nom_long: 'Makena Entertainment' } };
/* ancien formulaire : réglage « Get notified : ancien formulaire » coché */
const rendre = d => F.rendre(completer(F.schema, { ...d, inscription_formulaire: true }), ctx);
const passes = h => h.split('id="passes"')[1] || '';

test('annonce : chaque pass a la carte VIP « Get notified » qui garde le lien vers Sign up', () => {
  const { corps, tete } = rendre({ ...P, statut: 'annonce', ouverture: '' });
  const p = passes(corps);
  const n = (p.match(/class="pk-c[ "]/g) || []).length;
  assert.ok(n > 0);
  assert.equal((p.match(/class="pk-nt"/g) || []).length, n);
  assert.match(p, /Early access/);
  assert.match(p, /<a class="pk-nt-b" href="\/sign-up" data-nt[^>]*>[\s\S]*?Get notified(<\/span>)?<\/a>/);
  assert.match(tete, /\/assets\/festival\/notif\.js/);
});

test('en vente : ni carte VIP ni script de la feuille', () => {
  const { corps, tete } = rendre({ ...P, statut: 'en_vente', ouverture: '' });
  assert.doesNotMatch(corps, /pk-nt/);
  assert.doesNotMatch(tete, /notif\.js/);
});

test('navigateur : Get notified ouvre la feuille Join the list sans quitter la page, Échap la ferme', async () => {
  const srv = await serveur(async k => { const v = await enAnnonce('portimao')(k); return v && JSON.stringify({ ...JSON.parse(v), inscription_formulaire: true }); }); /* Portimão avant l'ouverture des ventes */
  const b = await chromium.launch();
  try {
    for (const largeur of [375, 1280]) {
      const ctxB = await b.newContext({ viewport: { width: largeur, height: 800 } });
      await horsLigne(ctxB);
      const pg = await ctxB.newPage();
      const fautes = []; pg.on('pageerror', e => fautes.push(e.message));
      await pg.goto(srv.url + '/portimao');
      const bouton = pg.locator('#passes [data-nt]').first();
      await bouton.scrollIntoViewIfNeeded();
      await bouton.click();
      const feuille = pg.locator('dialog.nt-sh[open]');
      await feuille.waitFor();
      assert.match(new URL(pg.url()).pathname, /\/portimao$/, 'on reste sur la page');
      assert.match(await feuille.locator('h2').innerText(), /join the list/i);
      assert.equal(await feuille.locator('form[data-formulaire="inscription"]').count(), 1);
      assert.equal(await feuille.locator('.fo-mc').count(), 0, 'pas de carte membre');
      /* la feuille est le cadre : la carte du formulaire n'y dessine ni contour ni fond (thème Halo compris) */
      assert.deepEqual(await feuille.locator('.fo-carte').evaluate(c => { const s = getComputedStyle(c); return [s.boxShadow, s.backgroundImage]; }), ['none', 'none']);
      /* le formulaire est vivant : un e-mail faux montre l'erreur au départ du champ */
      await feuille.locator('[name="email"]').fill('abc');
      await feuille.locator('[name="phone"]').focus();
      assert.match(await feuille.locator('#email-err').innerText(), /email/i);
      await pg.waitForFunction(() => !document.querySelector('dialog.nt-sh').getAnimations({ subtree: true }).some(a => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity));
      const boite = await feuille.boundingBox();
      if (largeur < 900) assert.ok(boite.y + boite.height >= 799, 'mobile : la feuille est collée en bas');
      assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await pg.keyboard.press('Escape');
      await pg.locator('dialog.nt-sh[open]').waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
      assert.equal(await pg.locator('dialog.nt-sh[open]').count(), 0);
      assert.deepEqual(fautes, []);
      await ctxB.close();
    }
  } finally { await b.close(); srv.close(); }
});
