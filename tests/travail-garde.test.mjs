// Admin à plusieurs : restaurer sa saisie ou publier un vieux brouillon n'efface pas le travail d'un autre ; un séjour réservé reste.
import './horloge.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseSupabase } from '../netlify/functions/admin-site.mjs';
import { fusionner, aGarder, reposer } from '../assets/admin/fusion.js';
import { creerMagasin } from '../assets/admin/reglages-doc.js';
import { publierEtDire } from '../assets/admin/pages-publier.js';

Object.assign(process.env, { ADMIN_SESSION_SECRET: 'secret-de-test-assez-long', ADMIN_USERNAME: 'lea', ADMIN_PASSWORD: 'mot-de-passe-long' });
const appel = async (base, corps, query = '') => {
  const r = await traiter(new Request('https://x/a' + query, { method: corps ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: corps ? JSON.stringify(corps) : undefined }), { base, purger: async () => true });
  return { statut: r.status, corps: await r.json() };
};

test('fusion : chaque champ garde le dernier changement, quel que soit celui qui l’a fait', () => {
  const d = { a: 1, b: 1, l: [{ code: 'X', p: 1, n: 'x' }, { code: 'Y', p: 1 }], t: ['u', 'v'] };
  assert.deepEqual(fusionner(d, { ...d, a: 2 }, { ...d, b: 3 }), { ...d, a: 2, b: 3 });
  assert.deepEqual(fusionner(d, { ...d, a: 2 }, { ...d, a: 9 }).a, 2, 'même champ : la saisie d’ici');
  /* ici : Y renommé, Z ajouté ; là-bas : X changé, Y déplacé, W ajouté */
  const ici = { ...d, l: [d.l[0], { code: 'Y', p: 1, n: 'neuf' }, { code: 'Z', p: 5 }] }, la = { ...d, l: [{ code: 'Y', p: 7 }, { code: 'X', p: 2, n: 'x' }, { code: 'W', p: 4 }] };
  assert.deepEqual(fusionner(d, ici, la).l, [{ code: 'X', p: 2, n: 'x' }, { code: 'Y', p: 7, n: 'neuf' }, { code: 'Z', p: 5 }, { code: 'W', p: 4 }]);
  assert.deepEqual(fusionner(d, { ...d, a: 2, l: [d.l[0]] }, { ...d, l: [{ code: 'X', p: 2, n: 'x' }, d.l[1]] }).l, [{ code: 'X', p: 2, n: 'x' }], 'retiré ici : reste retiré');
  assert.deepEqual(fusionner(d, { ...d, a: 2 }, { ...d, l: [d.l[1]] }).l, [d.l[1]], 'retiré là-bas : reste retiré');
  const f = [{ q: 'A', r: '1' }, { q: 'B', r: '2' }], plus = { q: 'C', r: '3' }, juste = [f[0], { q: 'B', r: 'deux' }];
  assert.deepEqual(fusionner(f, [plus, ...f], juste), [plus, ...juste], 'ajout ici, correction là-bas');
  assert.deepEqual(fusionner(f, juste, [...f, plus]), [...juste, plus], 'et l’inverse');
  assert.deepEqual(reposer({ vieux: 1 }, d), { vieux: 1 }, 'copie gardée par l’ancienne version de l’Admin');
  assert.deepEqual(reposer(aGarder(d, { ...d, a: 2 }), { ...d, b: 3 }), { ...d, a: 2, b: 3 });
});

test('réglages : conflit, recharger, restaurer, enregistrer → l’acompte changé par l’autre reste', async () => {
  const base = baseMemoire(), api = async (q, corps) => { const r = await appel(base, corps, q); if (r.statut !== 200) throw Object.assign(new Error(), { statut: r.statut, corps: r.corps }); return r.corps; };
  const garde = new Map(); let suivi = null;
  const reprises = { suivre: (k, f) => { suivi = [k, f]; }, lire: k => garde.get(k) ?? null, oublier: k => garde.delete(k) };
  const a = creerMagasin({ api }), b = creerMagasin({ api, reprises });
  await a.lire('sejours'); await b.lire('sejours');
  a.changer('sejours', 'sejours[0].acompte', 300); await a.enregistrer();
  b.changer('sejours', 'sejours[0].nom', 'Nouveau nom');
  await assert.rejects(b.enregistrer(), { statut: 409 });
  garde.set(suivi[0], JSON.parse(JSON.stringify(suivi[1]())));
  const c = creerMagasin({ api, reprises }); await c.reprendre(); await c.enregistrer();
  const s = JSON.parse(base.m.get('site:sejours').value).sejours[0];
  assert.deepEqual([s.acompte, s.nom], [300, 'Nouveau nom']);
});

test('vieux brouillon : publier refusé tant que les changements en ligne ne sont pas vus ; l’éditeur prévient', async () => {
  const base = baseMemoire(), q = '?action=page&id=contact', d = (await appel(base, null, q)).corps;
  const env = (action, titre, plus) => appel(base, { action, id: 'contact', contenu: { ...d.contenu, titre }, ...plus });
  const v1 = (await env('publier', 'Un', { version: null })).corps.version;
  const br = (await env('brouillon', 'Brouillon', { version: null, versionPublie: v1 })).corps.version;
  assert.equal((await appel(base, null, q)).corps.depasse, undefined, 'brouillon à jour : rien à dire');
  /* un autre publie (il n'a pas vu le brouillon) : le brouillon est gardé, puis devient vieux */
  const pub = base.m.get('site:page:en:contact'); base.m.set('site:page:en:contact', { ...pub, value: JSON.stringify({ ...JSON.parse(pub.value), titre: 'Correction' }), updated_at: '2026-12-31T00:00:00+00:00', updated_by: 'max' });
  const lu = (await appel(base, null, q)).corps;
  assert.deepEqual([lu.depasse, lu.publiePar, '_publie' in lu.contenu, lu.contenu.titre], [true, 'max', false, 'Brouillon']);
  /* gardé encore en brouillon depuis l'éditeur averti : l'avertissement ne s'efface pas */
  const br2 = (await env('brouillon', 'Brouillon', { version: br })).corps.version;
  assert.equal((await appel(base, null, q)).corps.depasse, true);
  const refus = await env('publier', 'Brouillon', { version: lu.versions.publie, versionBrouillon: br2 });
  assert.deepEqual([refus.statut, refus.corps.depasse, refus.corps.par], [409, true, 'max']);
  const dits = [];
  assert.equal(await publierEtDire({ id: 'contact', titre: 'Contact' }, { api: async (x, c) => { const r = await appel(base, c, x); if (r.statut !== 200) throw Object.assign(new Error(), { statut: r.statut, corps: r.corps }); return r.corps; }, annoncer: m => dits.push(m), signaler: () => dits.push('autre') }), false);
  assert.match(dits[0], /changée en ligne|changed online/);
  assert.equal((await env('publier', 'Brouillon', { version: lu.versions.publie, versionBrouillon: br2, depasse: true })).statut, 200);
  const enLigne = JSON.parse(base.m.get('site:page:en:contact').value);
  assert.deepEqual([enLigne.titre, '_publie' in enLigne], ['Brouillon', false]);
});

test('séjour réservé : ni supprimé, ni recodé ; sans réservation, oui ; réservations illisibles : refus', async () => {
  const essai = async (changer, reserve) => {
    const base = baseMemoire(), d = (await appel(base, null, '?action=reglage&nom=sejours')).corps, neuf = { ...d.contenu.sejours[0], code: 'BALI27', nom: 'Bali 2027' };
    const r = await appel(base, { action: 'reglage', nom: 'sejours', contenu: { sejours: [...d.contenu.sejours, neuf] }, version: null });
    assert.equal(r.statut, 200, JSON.stringify(r.corps)); base.reserve = reserve;
    return appel(base, { action: 'reglage', nom: 'sejours', contenu: { sejours: changer([...d.contenu.sejours, neuf]) }, version: r.corps.version });
  };
  const oui = async code => code === 'BALI27', sans = l => l.filter(s => s.code !== 'BALI27');
  const r = await essai(sans, oui); assert.equal(r.statut, 400); assert.match(r.corps.erreurs[0].message.fr, /Bali 2027.*réservations/);
  assert.equal((await essai(l => l.map(s => (s.code === 'BALI27' ? { ...s, code: 'BALI28' } : s)), oui)).statut, 400);
  assert.equal((await essai(l => l.map(s => (s.code === 'BALI27' ? { ...s, masque: true } : s)), oui)).statut, 200);
  assert.equal((await essai(sans, async () => false)).statut, 200);
  assert.equal((await essai(sans, async () => { throw new Error('panne'); })).statut, 503);
  const env = { SUPABASE_URL: 'https://b.test', SUPABASE_SERVICE_ROLE_KEY: 'k' }, urls = [];
  assert.equal(await baseSupabase(env, async u => { urls.push(String(u)); return new Response('[{"id":1}]'); }).reserve('BALI27'), true);
  assert.match(urls[0], /trip_bookings\?select=id&trip_id=eq\.BALI27/);
});

test('« Ouvrir les ventes » change la page et son brouillon ensemble : publier ensuite n’est pas un faux conflit', async () => {
  const base = baseMemoire(), pages = (await appel(base, null, '?action=liste')).corps.pages, id = pages.find(p => /^evenement/.test(p.modele) && p.statut === 'publie' && p.id === 'portimao-2027-welcome-party').id;
  const d = (await appel(base, null, '?action=page&id=' + id)).corps, fest = pages.find(p => p.modele === 'festival' && /portimao/.test(p.chemin));
  const v = (await appel(base, { action: 'publier', id, contenu: { ...d.contenu, landing: false }, version: null })).corps.version;
  assert.equal((await appel(base, { action: 'brouillon', id, contenu: { ...d.contenu, landing: false }, version: null, versionPublie: v })).statut, 200);
  const r = await appel(base, { action: 'soirees', id: fest.id, ouvrir: true });
  assert.equal(r.statut, 200, JSON.stringify(r.corps)); assert.ok(r.corps.faites.includes(id), JSON.stringify(r.corps));
  assert.equal((await appel(base, null, '?action=page&id=' + id)).corps.depasse, undefined);
});
