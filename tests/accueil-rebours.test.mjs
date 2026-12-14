// Accueil : le compte à rebours de la carte « destination mise en avant » peut être masqué depuis l'admin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chargerPage } from '../netlify/functions/lib/site/contenu.mjs';
import { rendre, schema } from '../netlify/functions/lib/site/modeles/accueil.mjs';
import { serveur, chromium } from './aide.mjs';

const CTX = { base: 'https://makenaevents.com', marque: { nom_long: 'Makena Entertainment' } };
const ACCUEIL = JSON.parse(readFileSync(new URL('../donnees/pages/accueil.json', import.meta.url), 'utf8'));
const lire = async () => null;
const html = async masquer => rendre((await chargerPage({ chemin: '/', lireReglage: lire,
  contenuForce: { ...ACCUEIL, prochain: { ...ACCUEIL.prochain, sans_rebours: masquer } } })).contenu, CTX).corps;
const cd = h => (h.match(/<span class="cd" id="ac-cd"[^>]*>/) || [''])[0];

test('schéma : interrupteur « Masquer le compte à rebours » dans la pastille prochain événement', () => {
  const champ = schema.find(c => c.cle === 'prochain').champs.find(c => c.cle === 'sans_rebours');
  assert.ok(champ, 'champ présent');
  assert.equal(champ.type, 'booleen');
  assert.match(champ.libelle.fr, /compte à rebours/i);
});

test('rendu : éteint = compte à rebours visible ; allumé = caché (la cible reste pour le second compte)', async () => {
  const vu = cd(await html(false));
  assert.ok(vu, 'compte présent');
  assert.doesNotMatch(vu, /\shidden/);
  const cache = cd(await html(true));
  assert.match(cache, /\shidden/);
  assert.match(cache, /data-cible="/);
});

test('navigateur : caché pour de vrai à 375 et 1280, carte sans débordement', async () => {
  const contenu = { ...ACCUEIL, prochain: { ...ACCUEIL.prochain, sans_rebours: true } };
  const srv = await serveur(async (cle) => cle === 'site:page:en:accueil' ? JSON.stringify(contenu) : null);
  const b = await chromium.launch();
  try {
    for (const width of [375, 1280]) {
      const p = await b.newPage({ viewport: { width, height: 800 } });
      const erreurs = []; p.on('pageerror', e => erreurs.push(e.message));
      await p.goto(srv.url + '/');
      await p.waitForSelector('.hero .nx');
      assert.equal(await p.isVisible('#ac-cd'), false, `caché à ${width}`);
      /* sans compte, le nom et les dates sont centrés en hauteur dans la carte (pas de vide dessous) */
      const ecart = await p.evaluate(() => { const c = document.querySelector('.hero .nx').getBoundingClientRect(), n = document.querySelector('.hero .nx .nm').getBoundingClientRect();
        return Math.abs((c.top + c.bottom) / 2 - (n.top + n.bottom) / 2); });
      assert.ok(ecart < 4, `centré à ${width} (écart ${ecart})`);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      assert.deepEqual(erreurs, []);
      await p.close();
    }
  } finally { await b.close(); srv.close?.(); }
});

test('navigateur : masqué, titre, bouton et carte descendent ; le bas de la carte ne bouge pas', async () => {
  const b = await chromium.launch();
  const mesure = async sans => {
    const contenu = { ...ACCUEIL, prochain: { ...ACCUEIL.prochain, sans_rebours: sans } };
    const srv = await serveur(async cle => cle === 'site:page:en:accueil' ? JSON.stringify(contenu) : null);
    const r = {};
    for (const width of [375, 708, 1280]) {
      const p = await b.newPage({ viewport: { width, height: 800 } });
      await p.goto(srv.url + '/');
      await p.waitForSelector('.hero .nx');
      r[width] = await p.evaluate(() => Object.fromEntries(['.hero h1', '.hero .nx'].map(s => { const x = document.querySelector(s).getBoundingClientRect(); return [s, [x.top, x.bottom]]; })));
      await p.close();
    }
    srv.close?.();
    return r;
  };
  try {
    const avec = await mesure(false), sans = await mesure(true);
    for (const w of [375, 708, 1280]) {
      assert.ok(sans[w]['.hero h1'][0] - avec[w]['.hero h1'][0] >= 10, `titre plus bas à ${w}`);
      assert.ok(sans[w]['.hero .nx'][0] > avec[w]['.hero .nx'][0], `carte plus basse à ${w}`);
      assert.ok(Math.abs(sans[w]['.hero .nx'][1] - avec[w]['.hero .nx'][1]) < 2, `bas de carte fixe à ${w}`);
    }
  } finally { await b.close(); }
});
