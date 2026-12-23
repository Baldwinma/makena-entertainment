// Comptes : la barre d'accès dit vrai (mêmes droits que le menu et le serveur) et suit le rôle choisi ;
// saisie abandonnée reprise, un seul envoi pour plusieurs changements, son propre compte protégé.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire, createAdminToken } from './aide-admin.mjs';

const require = createRequire(import.meta.url);
const comptes = require('../netlify/functions/lib/comptes.js');
let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav?.close(); srv?.close(); });
const remplie = () => { comptes.viderCache(); const base = baseMemoire(); base.m.set(comptes.CLE, { value: JSON.stringify([
  { nom: 'ama.k', role: 'proprietaire', hash: comptes.hacher('mot-de-passe-ama-123'), actif: true }, { nom: 'kofi.m', role: 'editeur', hash: comptes.hacher('mot-de-passe-kofi-123'), actif: true, par: 'ama.k' }]), updated_at: 'v1', updated_by: 'x' }); return base; };
const ouvrir = async (o = {}) => {
  const base = remplie(), p = await ouvrirAdmin(nav, srv, { base, largeur: 390, ...o });
  await p.goto(srv.url + '/admin#/comptes'); await p.waitForSelector('[data-compte="kofi.m"]');
  return { p, lu: n => JSON.parse(base.m.get(comptes.CLE).value).find(c => c.nom === n) };
};
const allumes = (p, sel) => p.$$eval(sel + ' .ca-oui', l => l.map(x => x.dataset.ca));

test('la barre d’accès montre exactement les écrans du menu de chaque rôle', async () => {
  const src = readFileSync(new URL('../assets/admin/admin.js', import.meta.url), 'utf8');
  const menu = Object.fromEntries([...src.match(/const PEUT = \{([\s\S]*?)\};/)[1].matchAll(/(\w+): \[([^\]]*)\]/g)].map(([, r, l]) => [r, [...l.matchAll(/'([^']+)'/g)].map(m => m[1])]));
  const { p } = await ouvrir();
  const acces = await p.evaluate(() => import('/assets/admin/comptes-acces.js').then(m => m.ACCES));
  for (const r of comptes.ROLES) assert.deepEqual([...acces[r]].sort(), menu[r].filter(k => acces.proprietaire.includes(k)).sort(), r);
  assert.deepEqual(menu.proprietaire.filter(k => !acces.proprietaire.includes(k) && !['voyages', 'securite'].includes(k)), [], 'un écran du menu manque dans la barre');
  await p.context().close();
});

test('choisir un rôle allume ses écrans tout de suite ; rôle et compte coupé partent en un seul enregistrement, la personne change de groupe', async () => {
  const { p, lu } = await ouvrir();
  assert.deepEqual(await allumes(p, '[data-compte="kofi.m"]'), ['pages', 'images']);
  await p.click('[data-compte="kofi.m"]');
  await p.click('#co-modif [data-co-role="accueil"]');
  assert.deepEqual(await allumes(p, '.vz-pan'), ['scan']);
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.getAttribute('#co-modif [data-co-role="editeur"]', 'aria-checked'), 'true', 'flèches du clavier');
  await p.keyboard.press('ArrowDown');
  await p.click('#co-modif [data-co-actif]');
  assert.deepEqual(await allumes(p, '.vz-pan'), [], 'compte coupé : plus rien');
  assert.equal(lu('kofi.m').role, 'editeur', 'rien n’est envoyé avant Enregistrer');
  await p.click('#co-modif [type=submit]');
  await p.waitForSelector('[data-co-groupe="accueil"] [data-compte="kofi.m"]');
  assert.deepEqual([lu('kofi.m').role, lu('kofi.m').actif], ['accueil', false]);
  assert.match(await p.textContent('[data-compte="kofi.m"] [data-co-statut]'), /coupé/i);
  assert.match(await p.getAttribute('[data-compte="kofi.m"]', 'aria-label'), /kofi\.m : Accueil, Coupé/);
  assert.deepEqual(p.errs, []);
  await p.context().close();
});

test('mot de passe : champ montré à la demande, 12 caractères minimum, puis changé', async () => {
  const { p, lu } = await ouvrir();
  await p.click('[data-compte="kofi.m"]');
  assert.equal(await p.locator('#co-mdp').count(), 0);
  await p.click('[data-co-mdp-ouvrir]');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'co-mdp');
  await p.fill('#co-mdp', 'court'); await p.click('#co-modif [type=submit]');
  assert.match(await p.textContent('[data-co-err]'), /12/);
  await p.fill('#co-mdp', 'un-nouveau-mot-de-passe'); await p.click('#co-modif [type=submit]');
  await p.waitForFunction(() => !document.querySelector('.vz-pan').open);
  assert.ok(comptes.verifierMdp('un-nouveau-mot-de-passe', lu('kofi.m').hash));
  assert.equal(lu('kofi.m').role, 'editeur');
  await p.context().close();
});

test('panneau fermé sans enregistrer : rien n’est perdu, « Reprendre » le rouvre tel quel', async () => {
  const { p } = await ouvrir();
  await p.click('[data-co-ajouter]');
  await p.fill('#co-nom', 'yaa'); await p.click('#co-ajout [data-co-role="editeur"]');
  await p.click('[data-vz-fermer]');
  await p.click('[data-ad-etat] button:has-text("Reprendre")');
  assert.equal(await p.inputValue('#co-nom'), 'yaa');
  assert.equal(await p.getAttribute('#co-ajout [data-co-role="editeur"]', 'aria-checked'), 'true');
  await p.context().close();
});

test('identifiant déjà pris : dit dans le panneau, qui reste ouvert ; son propre compte ne peut ni se couper ni se supprimer', async () => {
  const { p } = await ouvrir({ jeton: createAdminToken('ama.k', { role: 'proprietaire', src: 'compte' }) });
  await p.click('[data-co-ajouter]');
  await p.fill('#co-nom', 'kofi.m'); await p.fill('#co-mdp', 'mot-de-passe-long-1'); await p.click('#co-ajout [type=submit]');
  await p.waitForFunction(() => /déjà utilisé/.test(document.querySelector('[data-co-err]').textContent));
  await p.fill('#co-nom', ''); await p.fill('#co-mdp', ''); await p.click('[data-vz-fermer]');
  await p.click('[data-compte="ama.k"]');
  assert.equal(await p.locator('.vz-pan :is([data-supprimer],[data-co-role],[data-co-actif])').count(), 0);
  await p.context().close();
});

test('Comptes et Sécurité : aucun débordement à 360 et 1280, cibles de 44 px, texte d’au moins 13 px', async () => {
  for (const largeur of [360, 1280]) for (const ecran of ['comptes', 'securite']) {
    const { p } = await ouvrir({ largeur, routes: { '**/.netlify/functions/admin-2fa': r => r.fulfill({ contentType: 'application/json', body: '{"actif":true,"secours":6}' }) } });
    await p.goto(srv.url + '/admin#/' + ecran);
    if (ecran === 'comptes') await p.click('[data-compte="kofi.m"]'); else await p.waitForSelector('[data-2fa-couper]');
    const r = await p.evaluate(() => { const l = [...document.querySelectorAll('.vz *,.vz-pan *')].filter(x => x.getClientRects().length); return { d: document.documentElement.scrollWidth - innerWidth,
      cibles: l.filter(x => x.matches('button') && Math.min(x.getBoundingClientRect().height, x.getBoundingClientRect().width) < 44).map(x => x.outerHTML.slice(0, 90)),
      petits: l.filter(x => [...x.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(x).fontSize) < 13).map(x => x.textContent) }; });
    assert.ok(r.d <= 0, `${ecran} ${largeur}`); assert.deepEqual(r.cibles, []); assert.deepEqual(r.petits, []);
    await p.context().close();
  }
});
