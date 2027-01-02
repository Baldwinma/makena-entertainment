// Ventes › Inscrits › Écrire : essai obligatoire, jamais un désinscrit, jamais deux fois la même annonce, suivi et historique.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { SITE_URL: 'https://makenaevents.com', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'cle-de-test' });
const { traiter } = require('../netlify/functions/admin-campagne.js');
const { cle } = require('../netlify/functions/lib/desinscription.js');
const { cleSuivi } = require('../netlify/functions/lib/suivi.js');
const emails = require('../netlify/functions/lib/emails-site.js');
const suivi = require('../netlify/functions/admin-suivi.js');

const ENV = { RESEND_API_KEY: 'x', TICKET_FROM_EMAIL: 'Makena <t@x.co>', UNSUBSCRIBE_SECRET: 'secret-de-test-assez-long-123' };
const MAINTENANT = new Date('2027-02-01T12:00:00Z');
const PAGE = { slug: 'paris', genre: 'festival', chemin: '/paris', nom: 'Paris', debut: '2027-06-18', fin: '2027-06-22', dates: 'Jun 18–22, 2027', lieu: 'Paris, France', vend: true, billets: ['p1'], photos: ['images/accueil/paris.webp'],
  soirees: [{ nom: 'Boat <b>', date: 'Fri, Jun 18', photo: 'images/accueil/boat.webp', lien: '/paris#soiree-boat' }], passes: [{ id: 'p1', nom: '3X Pass' }], tarifs: [] };
const DISPO = async () => ({ soldOut: false, activeTier: { id: 'a', name: 'Release 1', amount: 3900, currency: 'eur' }, tiers: [{ id: 'a', name: 'Release 1', amount: 3900, currency: 'eur', remaining: 7, capacity: 50 }, { id: 'b', name: 'Release 2', amount: 4900, currency: 'eur' }] });
const inscrit = (liste, email, plus = {}) => ({ key: `site:liste:${liste}:${email}`, value: JSON.stringify({ email, liste, t: '2026-12-26T10:00:00.000Z', ...plus }) });
const base = (o = {}) => fausseBase({ app_settings: [inscrit('notif:paris', 'ana@x.co', { prenom: 'Ana' }), inscrit('notif:paris', 'bob@x.co'), inscrit('notif:paris', 'cat@x.co'), inscrit('membres', 'Ana@x.co', { prenom: 'Anna' }), inscrit('membres', 'dan@x.co')],
  event_orders: [{ id: 1, customer_email: 'cat@x.co', event_name: 'Paris', purchased_at: '2027-01-01T10:00:00Z', payment_status: 'paid' }], event_tickets: [], trip_bookings: [] }, { reel: true, ...o });
const contenu = (plus = {}) => ({ modele: 'ouverture', page: 'paris', theme: 'nuit', ...emails.DEFAUTS_EMAILS.camp_ouverture, ...plus });
function outils(b, plus = {}) {
  const envois = [];
  const deps = { env: ENV, requireRole: async () => ({ username: 'lea' }), getSupabase: () => b, lireDesinscrits: async () => new Set(), lirePages: async o => (!o.slugs || o.slugs.has('paris') ? [PAGE] : []), dispo: DISPO, charger: async () => {}, maintenant: MAINTENANT,
    envoyer: async (m, o) => { envois.push(...m.map(x => ({ ...x, o }))); return m.map(x => ({ email: x.to, ok: true })); }, ...plus };
  const post = async corps => { const r = await traiter({ httpMethod: 'POST', headers: {}, body: JSON.stringify(corps) }, deps); return { statut: r.statusCode, ...JSON.parse(r.body) }; };
  return { envois, deps, post };
}
const TOUTES = { liste: 'toutes' }, PARIS = { liste: 'notif:paris' };
const lire = (b, key) => JSON.parse(b.tables.app_settings.find(l => l.key === key).value);
beforeEach(() => emails.appliquerEmails(null));

test('aperçu : vrai e-mail avec couleurs, photo, prix en cours et soirées ; jamais le stock ; texte échappé', async () => {
  const { post, envois } = outils(base());
  const r = await post({ action: 'apercu', contenu: contenu({ titre: 'Hi <script>x</script>' }) });
  assert.equal(r.statut, 200);
  assert.equal(r.sujet, 'Paris is open: get your tickets');
  assert.match(r.html, /linear-gradient\(120deg,#FF9A3D/); assert.match(r.html, /fm=jpg/); assert.match(r.html, /€39/); assert.match(r.html, /Release 1, on sale now/);
  assert.match(r.html, /https:\/\/makenaevents\.com\/paris\?utm_source=email&amp;utm_medium=email&amp;utm_campaign=ouverture-paris#soiree-boat/);
  assert.match(r.html, /Boat &lt;b&gt;/); assert.doesNotMatch(r.html, /<script>/);
  assert.doesNotMatch(r.html, /remaining|spots? left|capacity/i); assert.doesNotMatch(r.html + r.sujet, /\{\w+\}|undefined|NaN/);
  assert.equal(r.essaye, null); assert.equal(envois.length, 0);
});

test('envoi refusé sans essai de CE contenu ; essais illimités ; un mot changé redemande un essai', async () => {
  const b = base(), { post, envois } = outils(b), envoi = 'clic-12345678';
  assert.equal((await post({ action: 'envoi', contenu: contenu(), cible: TOUTES, envoi })).code, 'essai_requis');
  for (let i = 0; i < 3; i++) assert.equal((await post({ action: 'essai', contenu: contenu(), test: 'moi@x.co' })).sent, 1);
  assert.equal(envois.length, 3); assert.ok(envois.every(m => m.to === 'moi@x.co' && m.subject.startsWith('[TEST] ') && m.o.idempotence === false));
  assert.equal((await post({ action: 'apercu', contenu: contenu() })).essaye, MAINTENANT.toISOString());
  assert.equal((await post({ action: 'envoi', contenu: contenu({ intro: 'Autre' }), cible: TOUTES, envoi })).code, 'essai_requis');
  const r = await post({ action: 'envoi', contenu: contenu(), cible: TOUTES, envoi });
  assert.deepEqual([r.statut, r.envoyes, r.reste], [200, 4, 0]);
  const partis = envois.slice(3);
  assert.deepEqual(partis.map(m => m.to).sort(), ['ana@x.co', 'bob@x.co', 'cat@x.co', 'dan@x.co']);
  assert.match(partis.find(m => m.to === 'bob@x.co').html, /Hey there/); assert.ok(partis.every(m => m.headers['List-Unsubscribe'] && /functions\/desinscription\?e=/.test(m.html)));
  const s = lire(b, cleSuivi('ana@x.co')); assert.deepEqual([s.contacte, s.par, s.envois.length], [MAINTENANT.toISOString(), 'lea', 1]);
  assert.deepEqual(lire(b, 'site:campagnes').map(h => [h.id, h.envoyes, h.liste, h.par]), [[envoi, 4, 'toutes', 'lea']]);
  assert.equal((await post({ action: 'envoi', contenu: contenu(), cible: TOUTES, envoi: 'clic-87654321' })).envoyes, 0, 'jamais deux fois la même annonce');
});

test('cible : une liste, sans les acheteurs, sans ceux contactés cette semaine, sans les désinscrits', async () => {
  const b = base(); b.tables.app_settings.push({ key: cleSuivi('dan@x.co'), value: JSON.stringify({ email: 'dan@x.co', contacte: '2027-01-30T10:00:00Z' }) });
  const { post } = outils(b, { lireDesinscrits: async () => new Set([cle('bob@x.co')]) });
  assert.deepEqual(await post({ action: 'compte', contenu: contenu(), cible: { ...TOUTES, pas: true, recents: true } }), { statut: 200, total: 4, desinscrits: 1, deja: 0, acheteurs: 1, recents: 1, envoyer: 1 });
  assert.equal((await post({ action: 'compte', contenu: contenu(), cible: PARIS })).envoyer, 2);
  assert.equal((await post({ action: 'compte', contenu: contenu(), cible: { liste: 'notif:rien' } })).code, 'liste');
});

test('achats, suivi ou désinscrits illisibles : personne ne reçoit rien', async () => {
  for (const [b, plus] of [[base({ erreurs: { 'event_orders:select': { message: 'panne' } } }), {}], [base(), { lireDesinscrits: async () => { throw new Error('panne'); } }]]) {
    const { post, envois } = outils(b, plus);
    await post({ action: 'essai', contenu: contenu(), test: 'moi@x.co' });
    const r = await post({ action: 'envoi', contenu: contenu(), cible: { ...TOUTES, pas: true }, envoi: 'clic-12345678' });
    assert.ok(r.statut >= 500); assert.equal(envois.length, 1);
  }
});

test('lot refusé en entier : arrêt dit, personne n’est marqué ; adresse refusée seule : pas « contactée », pas réessayée ; long envoi : la suite reprend', async () => {
  const b = base(), o = outils(b);
  await o.post({ action: 'essai', contenu: contenu(), test: 'moi@x.co' });
  const panne = outils(b, { envoyer: async m => m.map(x => ({ email: x.to, ok: false, lot: true })) });
  assert.deepEqual((r => [r.statut, r.code, r.reste])(await panne.post({ action: 'envoi', contenu: contenu(), cible: TOUTES, envoi: 'clic-12345678' })), [502, 'panne', 4]);
  assert.ok(!b.tables.app_settings.some(l => l.key === cleSuivi('ana@x.co')));
  const un = outils(b, { envoyer: async m => m.map(x => ({ email: x.to, ok: x.to !== 'bob@x.co' })) });
  const r = await un.post({ action: 'envoi', contenu: contenu(), cible: TOUTES, envoi: 'clic-12345678' });
  assert.deepEqual([r.envoyes, r.refuses, r.reste], [3, 1, 0]); assert.equal(lire(b, cleSuivi('bob@x.co')).contacte, '');
  /* dernier lot : une seule adresse, refusée. Ce n'est pas une panne : elle est notée et l'envoi se termine */
  const seul = base(), s = outils(seul, { envoyer: async m => m.map(x => ({ email: x.to, ok: false })) });
  await outils(seul).post({ action: 'essai', contenu: contenu(), test: 'moi@x.co' });
  const fin = await s.post({ action: 'envoi', contenu: contenu(), cible: TOUTES, envoi: 'clic-12345678' });
  assert.deepEqual([fin.statut, fin.envoyes, fin.refuses, fin.reste], [200, 0, 4, 0]);
  const grand = fausseBase({ app_settings: Array.from({ length: 250 }, (_, i) => inscrit('membres', `p${i}@x.co`)), event_orders: [], event_tickets: [], trip_bookings: [] }, { reel: true });
  const g = outils(grand, { budget: -1 }); await g.post({ action: 'essai', contenu: contenu(), test: 'moi@x.co' });
  const restes = []; for (let i = 0; i < 3; i++) restes.push((await g.post({ action: 'envoi', contenu: contenu(), cible: TOUTES, envoi: 'clic-12345678' })).reste);
  assert.deepEqual(restes, [150, 50, 0]); assert.equal(new Set(g.envois.map(m => m.to)).size, 251); assert.equal(g.envois.length, 251);
  assert.deepEqual(lire(grand, 'site:campagnes').map(h => h.envoyes), [250]);
});

test('refus : sans droit, mot inconnu, mot de page sans page, lien étrange, sans désinscription, adresse d’essai fausse', async () => {
  const b = base();
  assert.equal((await outils(b, { requireRole: async () => null }).post({ action: 'apercu' })).statut, 401);
  const { post } = outils(b);
  for (const [plus, code] of [[{ intro: 'Hi {prenom}' }, 'mot_inconnu'], [{ page: '' }, 'mot_sans_page'], [{ lien: 'javascript:alert(1)' }, 'lien'], [{ lien: '//evil.co' }, 'lien'], [{ sujet: '' }, 'texte_manquant'], [{ modele: 'x' }, 'contenu'], [{ page: 'rien' }, 'page_absente']]) assert.equal((await post({ action: 'apercu', contenu: contenu(plus) })).code, code);
  assert.equal((await post({ action: 'essai', contenu: contenu(), test: 'a@x.co, b@x.co' })).code, 'adresse');
  assert.equal((await outils(b, { env: { ...ENV, UNSUBSCRIBE_SECRET: '' } }).post({ action: 'essai', contenu: contenu(), test: 'a@x.co' })).statut, 424);
});

test('accueil : modèles, pages, thèmes, prêt ou non', async () => {
  const { deps } = outils(base()), r = JSON.parse((await traiter({ httpMethod: 'GET', headers: {} }, deps)).body);
  assert.deepEqual(r.modeles.map(m => m.cle), ['ouverture', 'release', 'derniere', 'voyage', 'libre']);
  assert.equal(r.pages[0].slug, 'paris'); assert.equal(r.pages[0].passes, undefined); assert.deepEqual(r.themes.map(t => t.cle), ['nuit', 'soleil', 'ocean', 'rouge', 'or', 'blanc', 'noir', 'makena']); assert.equal(r.pret, true);
});

test('fiche d’une personne : note et contact gardés, reçus par la liste', async () => {
  const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js'), { utiliserBase } = await import('./aide-fonctions.mjs'), b = base(); utiliserBase(b);
  process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
  const h = { authorization: 'Bearer ' + createAdminToken('lea') }, post = c => suivi.handler({ httpMethod: 'POST', headers: h, body: JSON.stringify(c) });
  assert.equal((await post({ email: 'Ana@x.co', note: ' Rappeler lundi ' })).statusCode, 200);
  const r = JSON.parse((await post({ email: 'ana@x.co', contacte: true })).body).suivi;
  assert.equal(r.note, 'Rappeler lundi'); assert.ok(r.contacte); assert.equal(r.par, 'lea');
  const l = JSON.parse((await require('../netlify/functions/admin-listes.js').handler({ httpMethod: 'GET', headers: h })).body);
  assert.deepEqual(Object.keys(l.suivi), ['ana@x.co']); assert.equal(l.suivi['ana@x.co'].envois, undefined);
  assert.equal((await post({ email: 'pas une adresse', note: 'x' })).statusCode, 400); assert.equal((await post({ email: 'a@x.co' })).statusCode, 400);
  assert.equal((await suivi.handler({ httpMethod: 'POST', headers: {}, body: '{}' })).statusCode, 401);
});

test('thèmes : aucune couleur violette ou rose-violette (pas la marque)', () => {
  const { THEMES, themeDe } = require('../netlify/functions/lib/affiche-mail.js');
  const teinte = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), d = M - Math.min(r, g, b); return d < 0.12 ? null : (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60; };
  for (const [nom, t] of Object.entries(THEMES)) for (const c of Object.values(t).flat().filter(x => /^#[0-9A-F]{6}$/i.test(x))) { const h = teinte(c); assert.ok(h === null || h < 235 || h > 345, `${nom} : ${c}`); }
  assert.equal(themeDe('auto', { nom: 'All Black Night' }), 'noir'); assert.equal(themeDe('noir', { nom: 'All White' }), 'noir'); assert.equal(themeDe('auto', { nom: 'R&B Day Party' }), 'nuit'); assert.equal(themeDe('rose', { nom: 'Paris' }), 'nuit');
});

test('photos libres, soirées choisies, ordre, second bouton : dans l’e-mail et dans l’empreinte', async () => {
  const { post } = outils(base()), html = async plus => { const r = await post({ action: 'apercu', contenu: contenu(plus) }); assert.equal(r.statut, 200, JSON.stringify(plus)); return r.html; };
  const SUPA = 'https://abc.supabase.co/storage/v1/object/public/site/envois/2027-01-fete-0123456789.webp';
  assert.match(await html({ photo: SUPA }), /fete-0123456789\.webp&amp;w=1200/);
  assert.doesNotMatch(await html({ photo: 'aucune', soirees: false }), /fm=jpg/);
  const libre = await html({ modele: 'libre', page: '', titre: 'Hi', intro: 'x', sujet: 's', photo: SUPA, photos: [SUPA, 'images/accueil/boat.webp', 'images/accueil/paris.webp'] });
  assert.equal(libre.match(/fm=jpg/g).length, 4, 'photo du haut et trois en bas, sans page');
  assert.doesNotMatch(await html({ seulement: [] }), /The parties/);
  const h = await html({ bouton2: 'See the parties', lien2: '/paris#week', ordre: ['titre', 'bouton', 'photo'] });
  assert.ok(h.indexOf('<h1') < h.indexOf('Get my tickets') && h.indexOf('Get my tickets') < h.indexOf('w=1200') && h.indexOf('w=1200') < h.indexOf('See the parties')); assert.match(h, /\/paris\?utm_source=email[^"]*#week/);
  const envoi = 'clic-12345678'; await post({ action: 'essai', contenu: contenu(), test: 'moi@x.co' });
  for (const plus of [{ photos: ['images/accueil/boat.webp'] }, { ordre: ['titre'] }, { seulement: [] }, { bouton2: 'Go', lien2: '/x' }, { photo: 'aucune' }]) assert.equal((await post({ action: 'envoi', contenu: contenu(plus), cible: TOUTES, envoi })).code, 'essai_requis', JSON.stringify(plus));
  for (const [plus, code] of [[{ photo: 'https://evil.co/a.jpg' }, 'photo'], [{ photos: ['javascript:x'] }, 'photo'], [{ photo: SUPA.replace('webp', 'mp4') }, 'photo'], [{ bouton2: 'Go' }, 'lien2_manquant'], [{ bouton2: 'Go', lien2: 'javascript:x' }, 'lien'], [{ theme: 'perso' }, 'couleurs'], [{ theme: 'perso', couleurs: { fond: '#000000', papier: 'red', bande: '#FFFFFF', accent: '#FF0000' } }, 'couleurs']]) assert.equal((await post({ action: 'apercu', contenu: contenu(plus) })).code, code);
});

test('ses propres couleurs : les textes restent lisibles, quel que soit le choix', () => {
  const { themePerso, contraste } = require('../netlify/functions/lib/affiche-mail.js');
  for (const c of ['#000000', '#FFFFFF', '#777777', '#808080', '#FF7A3D', '#0B6F80', '#C4162F', '#2FD0E3', '#6B6B6B']) {
    const t = themePerso({ fond: c, papier: c, bande: c, accent: c });
    for (const [a, b] of [[t.encre, t.papier], [t.doux, t.papier], [t.surBande, t.bande[0]], [t.surBande, t.bande[1]], [t.surAccent, t.accent]]) assert.ok(contraste(a, b) >= 4.5, `${c} ${a} ${b} ${contraste(a, b)}`);
  }
  assert.equal(themePerso({ fond: '#000000' }), null);
});
