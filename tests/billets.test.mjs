// Billets ajoutés dans l'admin (site:billets) : lus après ceux du code, sans jamais les changer ; prix et capacités par palier.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');
const billets = require('../netlify/functions/lib/site-tickets.js');
const dispo = require('../netlify/functions/lib/tier-availability.js');

const BRUNCH = {
  id: 'site_dc_sunset_brunch', nom: 'Sunset Brunch · D.C.', description: 'Bottomless brunch on the rooftop.', date: '2099-09-05', heure: '12:00 PM – 6:00 PM',
  lieu: 'Rooftop, Washington D.C.', devise: 'usd', actif: true,
  paliers: [{ nom: 'Early bird', prix: 25, capacite: 40, seuil: 5 }, { nom: 'Regular', prix: 35.5, capacite: null, seuil: 10 }],
};

test('le catalogue du code reste identique au centime près avec ou sans billets du site', () => {
  billets.appliquer([]);
  const avant = JSON.stringify(catalogue.listTicketDefinitions());
  billets.appliquer([BRUNCH, { ...BRUNCH, id: 'afriskii_ski_pass', nom: 'Pirate' }]);
  const apres = catalogue.listTicketDefinitions();
  const codeApres = apres.filter(t => !t.id.startsWith('site_'));
  assert.equal(JSON.stringify(codeApres), avant);
  assert.equal(catalogue.getTicketDefinition('afriskii_ski_pass').name, 'Afriskii x Makena — Ski & Snowboard Day Pass');
  assert.equal(apres.at(-1).id, 'site_dc_sunset_brunch');
  billets.appliquer([]);
});

test('un billet ajouté est trouvé par getTicketDefinition, au format du catalogue', () => {
  billets.appliquer([BRUNCH]);
  const t = catalogue.getTicketDefinition('site_dc_sunset_brunch');
  assert.equal(t.name, 'Sunset Brunch · D.C.');
  assert.equal(t.date, 'September 5, 2099');
  assert.equal(t.time, '12:00 PM – 6:00 PM');
  assert.equal(t.location, 'Rooftop, Washington D.C.');
  assert.equal(t.currency, 'usd');
  assert.equal(t.amount, 2500);
  assert.deepEqual(catalogue.getTicketTiers(t).map(x => [x.id, x.name, x.amount, x.capacity, x.lowInventoryThreshold]),
    [['tier_1', 'Early bird', 2500, 40, 5], ['tier_2', 'Regular', 3550, null, 10]]);
  assert.equal(catalogue.getTierDefinition('site_dc_sunset_brunch', 'tier_2').amount, 3550);
  assert.equal(catalogue.getTicketDefinitionByName('sunset brunch · d.c.').date, 'September 5, 2099');
  billets.appliquer([]);
  assert.equal(catalogue.getTicketDefinition('site_dc_sunset_brunch'), null);
});

test('mise en vente : un billet actif à venir a un palier actif ; inactif ou passé → complet', () => {
  billets.appliquer([BRUNCH, { ...BRUNCH, id: 'site_off', actif: false }, { ...BRUNCH, id: 'site_old', date: '2020-01-01' }]);
  const a = dispo.buildAvailability('site_dc_sunset_brunch', catalogue.getTicketDefinition('site_dc_sunset_brunch'), [{}, {}], []);
  assert.equal(a.activeTier.id, 'tier_1');
  assert.equal(a.activeTier.remaining, 38);
  for (const id of ['site_off', 'site_old']) assert.equal(dispo.buildAvailability(id, catalogue.getTicketDefinition(id)).soldOut, true, id);
  billets.appliquer([]);
});

test('prix et capacité modifiés par palier (ticket_config_overrides) s’appliquent aussi aux billets du site', () => {
  billets.appliquer([BRUNCH]);
  const a = dispo.buildAvailability('site_dc_sunset_brunch', catalogue.getTicketDefinition('site_dc_sunset_brunch'), [], [], new Map([['tier_1', { price_cents: 2000, capacity: 10 }]]));
  assert.equal(a.activeTier.amount, 2000);
  assert.equal(a.activeTier.remaining, 10);
  billets.appliquer([]);
});

test('billets invalides ignorés : identifiant hors site_, date fausse, aucun palier, prix négatif', () => {
  const r = billets.appliquer([BRUNCH, { ...BRUNCH, id: 'dc_x' }, { ...BRUNCH, id: 'site_a', date: '2027-02-30' }, { ...BRUNCH, id: 'site_b', paliers: [] }, { ...BRUNCH, id: 'site_c', paliers: [{ nom: 'X', prix: -1 }] }]);
  assert.deepEqual(r.map(t => t.id), ['site_dc_sunset_brunch']);
  billets.appliquer([]);
});

test('chargement depuis app_settings : appliqué, mis en cache 60 s, panne sans exception', async () => {
  let appels = 0;
  /* seules les lectures de site:billets comptent (le programme des destinations est lu juste après) */
  const f = async u => { if (String(u).includes('site%3Abillets')) appels++; return new Response(JSON.stringify([{ value: JSON.stringify([BRUNCH]) }])); };
  const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'k' };
  billets.oublierCache();
  assert.equal(await billets.chargerBilletsSite({ env, f, maintenant: 1000 }), true);
  assert.ok(catalogue.getTicketDefinition('site_dc_sunset_brunch'));
  await billets.chargerBilletsSite({ env, f, maintenant: 30_000 });
  assert.equal(appels, 1, 'en cache');
  const panne = async () => { throw new Error('réseau'); };
  assert.equal(await billets.chargerBilletsSite({ env, f: panne, maintenant: 200_000 }), false);
  assert.ok(catalogue.getTicketDefinition('site_dc_sunset_brunch'), 'la dernière liste connue reste');
  assert.equal(await billets.chargerBilletsSite({ env: {}, f, maintenant: 400_000 }), false);
  billets.appliquer([]); billets.oublierCache();
});

test('les fonctions de paiement chargent les billets du site avant de lire le catalogue', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['create-checkout-session.js', 'ticket-availability.js', 'lib/process-checkout-session.js', 'admin-ticket-config.js']) {
    assert.match(readFileSync(new URL('../netlify/functions/' + f, import.meta.url), 'utf8'), /await chargerBilletsSite\(\)/, f);
  }
});

/* ───────── Admin : billets ajoutés (site:billets) ───────── */
import { SCHEMA_BILLETS } from '../netlify/functions/lib/site/billets.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire, createAdminToken, ouvrirAdmin, ouvrirSoiree } from './aide-admin.mjs';
import { before, after } from 'node:test';
import { serveur, chromium } from './aide.mjs';

const JETON = createAdminToken('lea');
const appel = (base, corps, query = '') => traiter(new Request('https://x/a' + query, {
  method: corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + JETON }, body: corps ? JSON.stringify(corps) : undefined,
}), { base, purger: async () => true });

test('admin : lire les billets ajoutés (vide au départ), avec le schéma du formulaire', async () => {
  const r = await appel(baseMemoire(), null, '?action=billets');
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.deepEqual(d.contenu, { billets: [] });
  assert.equal(d.version, null);
  assert.equal(d.schema[0].cle, 'billets');
});

test('admin : enregistrer des billets écrit site:billets ; invalide → 400 par champ ; conflit → 409', async () => {
  const base = baseMemoire();
  const mauvais = await appel(base, { action: 'billets', contenu: { billets: [{ ...BRUNCH, id: 'dc_pirate' }] }, version: null });
  assert.equal(mauvais.status, 400);
  assert.ok((await mauvais.json()).erreurs.some(e => e.champ === 'billets[0].id'));
  const prixNegatif = await appel(base, { action: 'billets', contenu: { billets: [{ ...BRUNCH, paliers: [{ nom: 'X', prix: -5 }] }] }, version: null });
  assert.equal(prixNegatif.status, 400);
  assert.equal(base.m.size, 0);
  const ok = await appel(base, { action: 'billets', contenu: { billets: [BRUNCH] }, version: null });
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(base.m.get('site:billets').value)[0].id, 'site_dc_sunset_brunch');
  assert.equal((await appel(base, { action: 'billets', contenu: { billets: [] }, version: null })).status, 409);
});

let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });

const CONFIG = { tickets: [{ id: 'dc_welcome_party', name: 'DC Welcome Party', date: 'September 2, 2027', currency: 'usd', tiers: [
  { id: 'tier_1', name: 'Tier 1', defaultPrice: 2500, defaultCapacity: 20, effectivePrice: 3000, effectiveCapacity: 20, hasOverride: true, updatedBy: 'sam' },
  { id: 'tier_2', name: 'Tier 2', defaultPrice: 3500, defaultCapacity: null, effectivePrice: 3500, effectiveCapacity: null, hasOverride: false }] }] };

test('écran Billets et prix : prix d’un palier modifié en dollars, envoyé en centimes à la fonction existante', async () => {
  let envoi = null;
  const p = await ouvrirAdmin(nav, srv, { routes: { '**/.netlify/functions/admin-ticket-config': r => {
    if (r.request().method() === 'POST') { envoi = JSON.parse(r.request().postData()); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(CONFIG) });
  } } });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'dc_welcome_party');
  await p.waitForSelector('[data-palier="dc_welcome_party:tier_1"]');
  assert.equal(await p.inputValue('[data-palier="dc_welcome_party:tier_1"] [data-prix]'), '30'); /* 30 plutôt que 30.00 : la ligne de la release tient sur un téléphone */
  assert.match(await p.textContent('[data-palier="dc_welcome_party:tier_1"]'), /25\.00/, 'prix d’origine rappelé');
  await p.fill('[data-palier="dc_welcome_party:tier_1"] [data-prix]', '32.5');
  await p.fill('[data-palier="dc_welcome_party:tier_1"] [data-capacite]', '');
  await p.click('[data-palier="dc_welcome_party:tier_1"] [data-enregistrer]');
  await p.waitForSelector('[data-ad-etat]:not(:empty)');
  assert.deepEqual(envoi, { ticketId: 'dc_welcome_party', tierId: 'tier_1', priceCents: 3250, capacity: null });
  assert.deepEqual(p.errs, []);
});

test('écran Billets et prix : ajouter un billet du site puis l’enregistrer', async () => {
  const base = baseMemoire();
  const p = await ouvrirAdmin(nav, srv, { base, routes: { '**/.netlify/functions/admin-ticket-config': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(CONFIG) }) } });
  await p.goto(srv.url + '/admin#/billets');
  await p.waitForSelector('[data-liste-ajout="billets"]');
  await p.click('[data-liste-ajout="billets"]');
  await p.fill('[data-chemin="billets[0].id"]', 'site_dc_sunset_brunch');
  await p.fill('[data-chemin="billets[0].nom"]', 'Sunset Brunch');
  await p.fill('[data-chemin="billets[0].date"]', '2099-09-05');
  await p.click('[data-liste-ajout="billets[0].paliers"]');
  await p.fill('[data-chemin="billets[0].paliers[0].nom"]', 'Early bird');
  await p.fill('[data-chemin="billets[0].paliers[0].prix"]', '25');
  await p.check('[data-chemin="billets[0].actif"]');
  await p.click('[data-ad-action="billets"]');
  await p.waitForSelector('[data-ad-etat]:not(:empty)');
  const l = JSON.parse(base.m.get('site:billets').value);
  assert.equal(l[0].paliers[0].prix, 25);
  assert.equal(l[0].actif, true);
  assert.deepEqual(p.errs, []);
});

test('palier : identifiant stable — supprimer le premier palier ne donne pas son prix ni ses ventes au suivant', async () => {
  const base = baseMemoire();
  const r1 = await appel(base, { action: 'billets', contenu: { billets: [BRUNCH] }, version: null });
  const enr = JSON.parse(base.m.get('site:billets').value)[0];
  assert.deepEqual(enr.paliers.map(p => p.id), ['tier_1', 'tier_2'], 'identifiants attribués à l’enregistrement');
  const lu = await (await appel(base, null, '?action=billets')).json();
  assert.equal(lu.contenu.billets[0].paliers[1].id, 'tier_2', 'relus par le formulaire');
  const sansPremier = { ...lu.contenu.billets[0], paliers: [lu.contenu.billets[0].paliers[1], { nom: 'Late', prix: 50 }] };
  assert.equal((await appel(base, { action: 'billets', contenu: { billets: [sansPremier] }, version: (await r1.json()).version })).status, 200);
  const ids = JSON.parse(base.m.get('site:billets').value)[0].paliers.map(p => p.id);
  assert.deepEqual(ids, ['tier_2', 'tier_3'], 'jamais réutilisé');
  const def = billets.versCatalogue(JSON.parse(base.m.get('site:billets').value)[0]);
  assert.deepEqual(def.tiers.map(t => t.id), ['tier_2', 'tier_3']);
});

test('billet du site : nom d’un billet du code refusé (compteur de ventes partagé) ; dollars par défaut, euros possibles', async () => {
  const base = baseMemoire();
  const nomCode = catalogue.getTicketDefinition('dc_welcome_party').name;
  const r = await appel(base, { action: 'billets', contenu: { billets: [{ ...BRUNCH, nom: ' ' + nomCode.toUpperCase() }] }, version: null });
  assert.equal(r.status, 400);
  assert.ok((await r.json()).erreurs.some(e => e.champ === 'billets[0].nom'));
  assert.equal(billets.versCatalogue({ ...BRUNCH, devise: 'eur' }).currency, 'eur');
  assert.equal(billets.versCatalogue({ ...BRUNCH, devise: 'gbp' }).currency, 'usd');
  assert.equal(billets.versCatalogue(BRUNCH).currency, 'usd');
  assert.ok(!/–/.test(JSON.stringify(SCHEMA_BILLETS)), 'exemple d’horaire avec un trait d’union, lu par la fin de vente');
});

test('session expirée dans Billets : après reconnexion, les billets saisis peuvent être restaurés', async () => {
  let expire = true;
  const p = await ouvrirAdmin(nav, srv, {
    api: async q => (expire && q.method() === 'POST' ? (expire = false, { status: 401, contentType: 'application/json', body: '{"erreur":"session"}' }) : null),
    routes: { '**/.netlify/functions/admin-ticket-config': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(CONFIG) }) },
  });
  await p.goto(srv.url + '/admin#/billets');
  await p.waitForSelector('[data-liste-ajout="billets"]');
  await p.click('[data-liste-ajout="billets"]');
  await p.fill('[data-chemin="billets[0].id"]', 'site_dc_sunset_brunch');
  await p.fill('[data-chemin="billets[0].nom"]', 'Sunset Brunch');
  await p.fill('[data-chemin="billets[0].date"]', '2099-09-05');
  await p.click('[data-liste-ajout="billets[0].paliers"]');
  await p.fill('[data-chemin="billets[0].paliers[0].nom"]', 'Early bird');
  await p.fill('[data-chemin="billets[0].paliers[0].prix"]', '25');
  await p.click('[data-ad-action="billets"]');
  await p.waitForSelector('#ad-login');
  await p.fill('#ad-user', 'lea'); await p.fill('#ad-pass', 'bon');
  await p.click('#ad-login button[type=submit]');
  await p.waitForFunction(() => /gardées sur cet appareil/.test(document.querySelector('[data-ad-etat]')?.textContent || ''));
  assert.equal(await p.$('[data-chemin="billets[0].nom"]'), null, 'version enregistrée affichée d’abord');
  await p.click('[data-ad-etat] button');
  await p.waitForFunction(() => document.querySelector('[data-chemin="billets[0].nom"]')?.value === 'Sunset Brunch');
  assert.deepEqual(p.errs, []);
});

test('écran Billets : refus du serveur (400) affiché tel quel, pas « erreur réseau »', async () => {
  const p = await ouvrirAdmin(nav, srv, { routes: { '**/.netlify/functions/admin-ticket-config': r => {
    if (r.request().method() === 'POST') return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"Capacity cannot be below tickets already sold (12)."}' });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(CONFIG) });
  } } });
  await p.goto(srv.url + '/admin#/billets');
  await ouvrirSoiree(p, 'dc_welcome_party');
  await p.waitForSelector('[data-palier="dc_welcome_party:tier_1"]');
  await p.fill('[data-palier="dc_welcome_party:tier_1"] [data-capacite]', '5');
  await p.click('[data-palier="dc_welcome_party:tier_1"] [data-enregistrer]');
  await p.waitForFunction(() => /already sold/.test(document.querySelector('[data-palier="dc_welcome_party:tier_1"]').closest('table').parentElement.textContent));
  assert.deepEqual(p.errs, []);
});

test('Billets : saisie faite pendant l’enregistrement gardée et toujours « non enregistrée »', async () => {
  let p;
  p = await ouvrirAdmin(nav, srv, {
    api: async q => { if (q.method() === 'POST') await p.fill('[data-chemin="billets[0].nom"]', 'Tapé pendant'); return null; },
    routes: { '**/.netlify/functions/admin-ticket-config': r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(CONFIG) }) },
  });
  await p.goto(srv.url + '/admin#/billets');
  await p.waitForSelector('[data-liste-ajout="billets"]');
  await p.click('[data-liste-ajout="billets"]');
  await p.fill('[data-chemin="billets[0].id"]', 'site_dc_sunset_brunch');
  await p.fill('[data-chemin="billets[0].nom"]', 'Sunset Brunch');
  await p.fill('[data-chemin="billets[0].date"]', '2099-09-05');
  await p.click('[data-liste-ajout="billets[0].paliers"]');
  await p.fill('[data-chemin="billets[0].paliers[0].nom"]', 'Early bird');
  await p.fill('[data-chemin="billets[0].paliers[0].prix"]', '25');
  await p.click('[data-ad-action="billets"]');
  await p.waitForFunction(() => /enregistr/i.test(document.querySelector('[data-ad-etat]').textContent));
  assert.equal(await p.inputValue('[data-chemin="billets[0].nom"]'), 'Tapé pendant');
  let vu = '';
  p.once('dialog', d => { vu = d.message(); d.dismiss(); });
  await p.evaluate(() => { location.hash = '#/'; });
  await p.waitForTimeout(300);
  assert.match(vu, /pas enregistr/);
});

test('admin : billets rangés sous leur destination (page festival ou page soirée qui les vend)', async () => {
  const d = await (await appel(baseMemoire(), null, '?action=billets')).json();
  assert.ok(Array.isArray(d.destinations) && d.destinations.some(x => x.id === 'dc'), 'destinations');
  assert.equal(d.rangement.dc_welcome_party, 'dc', 'soirée D.C. via sa page');
  assert.equal(d.rangement.pt27_pass_3, 'portimao', 'pass via les packages');
  assert.equal(d.rangement.welcome_party, 'portimao', 'soirée 2026 via la page soirée');
});
