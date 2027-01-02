// Admin : billets déjà vendus protégés, page archivée = vente fermée, page jamais publiée gardée, double vérification sans piège.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin, baseMemoire, createAdminToken } from './aide-admin.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseSupabase } from '../netlify/functions/admin-site.mjs';

const require = createRequire(import.meta.url);
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr'), toDataURL: async () => 'data:image/png;base64,eA==' });
Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test-assez-long', ADMIN_USERNAME: 'lea', ADMIN_PASSWORD: 'mot-de-passe-long' });
const df = require('../netlify/functions/lib/deux-facteurs.js');
const site = require('../netlify/functions/lib/site-tickets.js');
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');
let srv, nav;
before(async () => { srv = await serveur(); nav = await chromium.launch(); });
after(async () => { await nav.close(); srv.close(); });
const appel = async (base, corps, query = '') => { const r = await traiter(new Request('https://x/a' + query, { method: corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: corps ? JSON.stringify(corps) : undefined }), { base, purger: async () => true }); return { statut: r.status, corps: await r.json() }; };

const BRUNCH = { id: 'site_brunch', nom: 'Sunset Brunch', date: '2099-09-05', actif: true, paliers: [{ nom: 'GA', prix: 30 }] };
test('billet du site déjà vendu : ni supprimé, ni renommé ; désactivé et changé de prix, oui ; ventes illisibles : refus', async () => {
  const essai = async (billets, vendu = async b => b.id === 'site_brunch') => {
    const base = baseMemoire(), v = (await appel(base, { action: 'billets', contenu: { billets: [BRUNCH] }, version: null })).corps.version;
    base.vendu = vendu;
    return appel(base, { action: 'billets', contenu: { billets }, version: v });
  };
  const retire = await essai([]);
  assert.equal(retire.statut, 400); assert.match(retire.corps.erreurs[0].message.fr, /Sunset Brunch.*vendu/);
  const renomme = await essai([{ ...BRUNCH, nom: 'Autre nom' }]);
  assert.equal(renomme.statut, 400); assert.equal(renomme.corps.erreurs[0].champ, 'billets[0].nom');
  assert.equal((await essai([{ ...BRUNCH, actif: false, paliers: [{ nom: 'GA', prix: 40 }] }])).statut, 200);
  assert.equal((await essai([], async () => false)).statut, 200, 'jamais vendu : se supprime');
  assert.equal((await essai([], async () => { throw new Error('panne'); })).statut, 503);
});

test('vendu ? lu dans les billets émis, puis dans les commandes (pass)', async () => {
  const env = { SUPABASE_URL: 'https://b.test', SUPABASE_SERVICE_ROLE_KEY: 'k' }, urls = [];
  const avec = reponses => baseSupabase(env, async u => { urls.push(String(u)); const r = reponses(String(u)); return new Response(JSON.stringify(r), { status: r ? 200 : 500 }); });
  assert.equal(await avec(u => (u.includes('event_tickets') ? [{ ticket_code: 'A' }] : [])).vendu({ id: 'site_a', nom: 'A & B' }), true);
  assert.equal(await avec(u => (u.includes('event_orders') ? [{ id: 1 }] : [])).vendu({ id: 'site_a', nom: 'A & B' }), true);
  assert.equal(await avec(() => []).vendu({ id: 'site_a', nom: 'A & B' }), false);
  assert.ok(urls.some(u => u.includes('event_name=eq.A%20%26%20B')));
  await assert.rejects(avec(() => null).vendu({ id: 'site_a', nom: 'A' }));
});

test('page archivée : ses billets ne se vendent plus, sauf si une page en ligne les vend', async () => {
  const page = (id, billet) => ({ key: 'site:page:en:' + id, value: JSON.stringify({ statut: 'en_vente', billet_id: billet }) });
  const vrai = globalThis.fetch;
  const index = [{ id: 'vieille', modele: 'evenement', statut: 'archive' }, { id: 'double', modele: 'evenement', statut: 'archive' }, { id: 'neuve', modele: 'evenement', statut: 'publie' }];
  const lignes = [page('vieille', 'site_vieux'), page('double', 'site_double'), page('neuve', 'site_double')];
  const charger = async idx => {
    site.oublierCache();
    const f = async u => { const q = decodeURIComponent(String(u)); return new Response(JSON.stringify(q.includes('site:index') ? [{ key: 'site:index', value: JSON.stringify(idx) }] : q.includes('site:page:en:') ? lignes.filter(l => q.includes(l.key)) : [])); };
    await site.chargerBilletsSite({ env: { SUPABASE_URL: 'https://b.test', SUPABASE_SERVICE_ROLE_KEY: 'k' }, f });
  };
  try {
    await charger(index);
    assert.deepEqual(['site_vieux', 'site_double', 'site_sans_page'].map(id => catalogue.venteFermee(id)), [true, false, false]);
    await charger(index.slice(0, 1));
    assert.equal(catalogue.venteFermee('site_vieux'), true, 'aucune page en ligne');
  } finally { globalThis.fetch = vrai; site.oublierCache(); catalogue.setVentePages(null); catalogue.setGroupesPass({}); }
});

test('lieu changé dans l’Admin : retrouvé par la soirée, même si son nom a changé ; anciennes lignes sans identifiant gardées', async () => {
  const { lire } = require('../netlify/functions/lib/contenu-soiree.js');
  const b = fausseBase({ event_content_overrides: [{ ticket_id: 'a1', event_name: 'Nouveau nom', location: 'Kadoc' }, { ticket_id: 'a2', event_name: 'Ancien nom', location: 'Ailleurs' }, { ticket_id: null, event_name: 'Vieille', location: 'Lux' }] });
  assert.equal((await lire(b, { ticket_id: 'a1', event_name: 'Ancien nom' })).location, 'Kadoc');
  assert.equal((await lire(b, { ticket_id: 'zz', event_name: 'Ancien nom' })), null, 'jamais le lieu d’une autre soirée');
  assert.equal((await lire(b, { ticket_id: 'zz', event_name: 'Vieille' })).location, 'Lux');
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
  utiliserBase(fausseBase({ ...b.tables, app_settings: [], event_tickets: [{ ticket_code: 'MK-AAAAAAAA', ticket_id: 'a1', event_name: 'Ancien nom', event_location: 'TBA', status: 'valid' }] }));
  const vrai = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  try {
    const r = await require('../netlify/functions/public-ticket.js').handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { ticket: 'MK-AAAAAAAA' } });
    assert.equal(JSON.parse(r.body).ticket.eventLocation, 'Kadoc', r.body);
  } finally { globalThis.fetch = vrai; for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) delete process.env[k]; }
});

const NEUVE = () => { const base = baseMemoire(); base.m.set('site:index', { value: JSON.stringify([{ id: 'fete_neuve', modele: 'evenement', chemin: '/events/fete-neuve', titre: 'Fête neuve', statut: 'brouillon' }]), updated_at: 'v1' }); base.m.set('site:brouillon:en:fete_neuve', { value: JSON.stringify({ nom: 'Fête neuve' }), updated_at: 'b1' }); return base; };
test('page jamais publiée : « Abandonner le brouillon » n’existe pas et le serveur refuse (tout le travail serait perdu)', async () => {
  const base = NEUVE();
  const r = await appel(base, { action: 'retablir', id: 'fete_neuve', versionBrouillon: 'b1' });
  assert.deepEqual([r.statut, r.corps.erreur], [400, 'jamais_publie']); assert.ok(base.m.has('site:brouillon:en:fete_neuve'));
  const p = await ouvrirAdmin(nav, srv, { base });
  await p.goto(srv.url + '/admin#/page/fete_neuve'); await p.waitForSelector('[data-ad-action="archiver"]', { state: 'attached' });
  assert.equal(await p.locator('[data-ad-action="retablir"]').count(), 0);
  assert.deepEqual(p.errs, []); await p.context().close();
  const q = await ouvrirAdmin(nav, srv);
  await q.goto(srv.url + '/admin#/page/terms'); await q.waitForSelector('[data-ad-action="archiver"]', { state: 'attached' });
  assert.equal(await q.locator('[data-ad-action="retablir"]').count(), 1, 'page en ligne : toujours possible');
  await q.context().close();
});

test('première publication : la nouvelle version de l’index est rendue, l’archivage qui suit passe', async () => {
  const base = baseMemoire();
  const cree = await appel(base, { action: 'creer', modele: 'simple', titre: 'Essai', chemin: '/essai', depuis: 'terms', versionIndex: null });
  assert.equal(cree.statut, 200, JSON.stringify(cree.corps));
  const id = JSON.parse(base.m.get('site:index').value).at(-1).id;
  const lu = (await appel(base, null, '?action=page&id=' + id)).corps;
  const pub = await appel(base, { action: 'publier', id, contenu: { ...lu.contenu, seo_titre: 'Essai', seo_description: 'Une page d’essai.' }, version: null, versionBrouillon: lu.versions.brouillon });
  assert.equal(pub.statut, 200, JSON.stringify(pub.corps));
  assert.equal(pub.corps.versionIndex, base.m.get('site:index').updated_at);
  assert.equal((await appel(base, { action: 'archiver', id, versionIndex: pub.corps.versionIndex })).statut, 200);
});

const deuxFa = (b, ip = '10.1.0.1') => require('../netlify/functions/admin-2fa.js').handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea'), 'x-nf-client-connection-ip': ip }, body: JSON.stringify(b) });
async function avec2fa(f) {
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle' });
  const b = fausseBase({ app_settings: [] }, { reel: true }); utiliserBase(b);
  try {
    const p = JSON.parse((await deuxFa({ action: 'preparer' })).body), a = JSON.parse((await deuxFa({ action: 'activer', attente: p.attente, code: df.totp(p.secret) })).body);
    return await f({ b, p, a });
  } finally { for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) delete process.env[k]; }
}
test('téléphone perdu : un code de secours crée de nouveaux codes et coupe la double vérification ; il ne sert qu’une fois', async () => {
  await avec2fa(async ({ a }) => {
    const n = await deuxFa({ action: 'secours', code: a.secours[0] }); assert.equal(n.statusCode, 200);
    assert.equal((await deuxFa({ action: 'desactiver', code: a.secours[1] })).statusCode, 400, 'ancien code annulé');
    assert.equal((await deuxFa({ action: 'desactiver', code: JSON.parse(n.body).secours[0] })).statusCode, 200);
    assert.equal(await df.lire('lea'), null);
  });
});
test('double vérification déjà active : impossible de la remplacer sans code', async () => {
  await avec2fa(async ({ b, p }) => {
    const avant = b.tables.app_settings[0].value;
    for (const c of [{ action: 'preparer' }, { action: 'activer', attente: df.attente('lea', p.secret), code: df.totp(p.secret) }]) { const r = await deuxFa(c); assert.deepEqual([r.statusCode, JSON.parse(r.body).erreur], [409, 'deja']); }
    assert.equal(b.tables.app_settings[0].value, avant);
  });
});
test('codes devinés : bloqué après dix erreurs', async () => {
  await avec2fa(async () => {
    const codes = []; for (let i = 0; i < 12; i++) codes.push((await deuxFa({ action: 'desactiver', code: '000000' }, '10.1.0.9')).statusCode);
    assert.equal(codes[0], 400); assert.equal(codes.at(-1), 429);
  });
});

test('compte supprimé puis recréé : il ne garde pas l’ancienne double vérification', async () => {
  const comptes = require('../netlify/functions/lib/comptes.js'); comptes.viderCache();
  const base = baseMemoire(); base.m.set('site:2fa:ama', { value: '{}', updated_at: 'x' });
  base.m.set(comptes.CLE, { value: JSON.stringify([{ nom: 'Ama', role: 'editeur', hash: comptes.hacher('mot-de-passe-ama-1'), actif: true }]), updated_at: 'v1' });
  const r = await appel(base, { action: 'compte-supprimer', nom: 'Ama', version: 'v1' });
  assert.equal(r.statut, 200); assert.equal(base.m.has('site:2fa:ama'), false);
  base.m.set('site:2fa:ama', { value: '{}', updated_at: 'x' }); /* reste d'une ancienne suppression */
  assert.equal((await appel(base, { action: 'compte', nouveau: true, nom: 'ama', role: 'editeur', mdp: 'mot-de-passe-ama-2', version: r.corps.version })).statut, 200);
  assert.equal(base.m.has('site:2fa:ama'), false); comptes.viderCache();
});

test('écran Sécurité : « Utiliser un code de secours » accepte un code de 8 caractères', async () => {
  const envois = [];
  const p = await ouvrirAdmin(nav, srv, { largeur: 375, routes: { '**/.netlify/functions/admin-2fa': r => { const q = r.request(); if (q.method() === 'POST') envois.push(JSON.parse(q.postData())); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ actif: !envois.length, secours: 5 }) }); } } });
  await p.goto(srv.url + '/admin#/securite'); await p.click('[data-2fa-couper]');
  await p.click('[data-2fa-avec-secours]');
  assert.equal(await p.getAttribute('#mka-2fa-code', 'inputmode'), 'text');
  await p.fill('#mka-2fa-code', 'abc'); await p.click('[data-2fa-confirmer]');
  assert.match(await p.textContent('#mka-2fa-err'), /8/);
  await p.fill('#mka-2fa-code', 'abcd-2345');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await p.click('[data-2fa-confirmer]'); await p.waitForSelector('[data-2fa-activer]');
  assert.deepEqual(envois, [{ action: 'desactiver', code: 'abcd-2345' }]);
  assert.deepEqual(p.errs, []); await p.context().close();
});
