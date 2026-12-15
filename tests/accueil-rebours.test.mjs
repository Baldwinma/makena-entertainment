// Accueil : « Masquer le compte à rebours » retire toute la carte de la destination mise en avant (photo, NEXT, ville, dates, compte).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chargerPage } from '../netlify/functions/lib/site/contenu.mjs';
import { rendre, schema } from '../netlify/functions/lib/site/modeles/accueil.mjs';
import { serveur, chromium } from './aide.mjs';

const CTX = { base: 'https://makenaevents.com', marque: { nom_long: 'Makena Entertainment' } };
const ACCUEIL = JSON.parse(readFileSync(new URL('../donnees/pages/accueil.json', import.meta.url), 'utf8'));
const avecOption = sans => ({ ...ACCUEIL, prochain: { ...ACCUEIL.prochain, sans_rebours: sans } });

test('schéma : un seul interrupteur « Masquer le compte à rebours » dans la pastille prochain événement', () => {
  const champs = schema.find(c => c.cle === 'prochain').champs;
  const champ = champs.find(c => c.cle === 'sans_rebours');
  assert.ok(champ, 'champ présent');
  assert.equal(champ.type, 'booleen');
  assert.match(champ.libelle.fr, /compte à rebours/i);
  assert.equal(champs.filter(c => c.type === 'booleen').length, 1, 'pas de second interrupteur');
});

test('rendu : allumé = toute la carte cachée ; la cible du compte reste dans la page', async () => {
  const html = async sans => rendre((await chargerPage({ chemin: '/', lireReglage: async () => null, contenuForce: avecOption(sans) })).contenu, CTX).corps;
  const carte = h => (h.match(/<a class="nx"[^>]*>/) || [''])[0];
  assert.doesNotMatch(carte(await html(false)), /\shidden/);
  const cache = await html(true);
  assert.match(carte(cache), /\shidden/);
  assert.match(cache, /id="ac-cd" data-cible="/);
});

test('navigateur : carte cachée, titre et bouton descendent, sans débordement ni erreur (375 et 1280)', async () => {
  const b = await chromium.launch();
  const mesure = async sans => {
    const srv = await serveur(async cle => cle === 'site:page:en:accueil' ? JSON.stringify(avecOption(sans)) : null);
    const r = {};
    for (const width of [375, 1280]) {
      const p = await b.newPage({ viewport: { width, height: 800 } });
      const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
      await p.goto(srv.url + '/');
      await p.waitForSelector('.hero h1');
      await p.waitForTimeout(300);
      r[width] = await p.evaluate(() => ({ nx: !!document.querySelector('.hero .nx')?.offsetParent,
        h1: document.querySelector('.hero h1').getBoundingClientRect().top,
        btn: document.querySelector('.hero .btn').getBoundingClientRect().bottom,
        deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth }));
      r[width].erreurs = erreurs;
      await p.close();
    }
    srv.close?.();
    return r;
  };
  try {
    const avec = await mesure(false), sans = await mesure(true);
    for (const w of [375, 1280]) {
      assert.equal(avec[w].nx, true);
      assert.equal(sans[w].nx, false, `carte cachée à ${w}`);
      assert.ok(sans[w].h1 - avec[w].h1 >= 30, `titre bien plus bas à ${w}`);
      assert.ok(sans[w].btn > avec[w].btn, `bouton plus bas à ${w}`);
      assert.equal(sans[w].deborde, false);
      assert.deepEqual(sans[w].erreurs, []);
    }
  } finally { await b.close(); }
});
