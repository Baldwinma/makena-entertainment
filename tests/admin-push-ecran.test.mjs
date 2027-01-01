// Réglages › Règles › Notifications sur ce téléphone : activer, choisir, essayer, couper ; téléphone qui refuse ou ne sait pas faire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';
import { ouvrirAdmin } from './aide-admin.mjs';
import { ROUTES } from './donnees-admin.mjs';
import { createRequire } from 'node:module';
const { EVENEMENTS, empreinte } = createRequire(import.meta.url)('../netlify/functions/lib/push.js');

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b?.close(); srv?.close(); });
const ADRESSE = 'https://fcm.googleapis.com/fcm/send/abc', ID = empreinte(ADRESSE), CLE = 'B' + 'A'.repeat(86);
/** Faux service d'abonnement du navigateur (Chromium sans écran n'en a pas). */
const faux = permission => `(() => { let perm = '${permission}', abo = null; const a = { endpoint: '${ADRESSE}', options: {}, toJSON: () => ({ endpoint: '${ADRESSE}', keys: { p256dh: 'x', auth: 'y' } }), unsubscribe: async () => { abo = null; window.__desabonne = 1; return true; } };
  Object.defineProperty(Notification, 'permission', { get: () => perm }); Notification.requestPermission = async () => { window.__demande = (window.__demande || 0) + 1; return perm = perm === 'default' ? 'granted' : perm; };
  if (perm === 'granted') abo = a; PushManager.prototype.getSubscription = async () => abo; PushManager.prototype.subscribe = async o => { window.__cle = o.applicationServerKey.length; return abo = a; }; })()`;
async function ouvrir({ permission = 'default', telephones = [], largeur = 375, statut, avant, langue, attendre = '[data-pu-aide]' } = {}) {
  const etat = { telephones, seuil: 10 }, corps = [];
  const route = async r => {
    const q = r.request(), rep = (d, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(d) });
    if (q.method() === 'GET') return rep({ cle: CLE, evenements: EVENEMENTS, seuil: etat.seuil, seuils: [5, 10, 15, 20, 30], telephones: etat.telephones });
    const c = JSON.parse(q.postData()); corps.push(c);
    const s = statut?.(c); if (s) return rep({ erreur: 'x' }, s);
    if (c.action === 'activer') { const t = { id: ID, appareil: c.appareil, compte: 'lea', choix: c.choix || [...EVENEMENTS] }; etat.telephones = [t, ...etat.telephones.filter(x => x.id !== ID)]; return rep({ ok: true, telephone: t }); }
    if (c.action === 'retirer') etat.telephones = etat.telephones.filter(x => x.id !== c.id);
    if (c.action === 'choix') etat.telephones.find(x => x.id === c.id).choix = c.choix;
    return rep({ ok: true });
  };
  const p = await ouvrirAdmin(b, srv, { largeur, langue, routes: { ...ROUTES, '**/.netlify/functions/admin-push': route }, avant: avant || faux(permission) });
  await p.goto(srv.url + '/admin/#/reglages/push'); await p.waitForSelector(attendre);
  return { p, corps, etat };
}
const moi = (choix = [...EVENEMENTS]) => ({ id: ID, appareil: 'Android, Chrome', compte: 'lea', choix });

test('activer : permission demandée au toucher seulement, tous les événements cochés, essai possible', async () => {
  const { p, corps } = await ouvrir();
  assert.equal(await p.evaluate(() => window.__demande), undefined);
  await p.click('[data-pu-activer]'); await p.waitForSelector('[data-pu-choix]');
  assert.equal(await p.evaluate(() => window.__cle), 65); assert.equal(corps[0].action, 'activer'); assert.equal(corps[0].langue, 'fr');
  assert.deepEqual((await p.$$eval('[data-pu-choix]', l => l.map(x => [x.dataset.puChoix, x.getAttribute('aria-checked')]))).sort(), EVENEMENTS.map(e => [e, 'true']).sort());
  await p.click('[data-pu-essai]'); await p.waitForFunction(() => /Essai envoyé/.test(document.querySelector('[data-ad-etat]').textContent));
  assert.deepEqual(corps.at(-1), { action: 'essai', id: ID });
  assert.match(await p.getAttribute('[data-rg-barre]', 'data-rg-barre'), /cachee/, 'rien à enregistrer en bas');
  assert.deepEqual(p.errs, []); await p.context().close();
});

test('choisir : gardé tout de suite, deux choix rapides gardés tous les deux, seuil caché avec son événement ; refus du serveur : le choix revient', async () => {
  let panne = false; const { p, corps, etat } = await ouvrir({ permission: 'granted', telephones: [moi()], statut: c => (panne && c.action === 'choix' ? 500 : 0), attendre: '[data-pu-choix]' });
  await p.click('[data-pu-choix=avis]'); await p.click('[data-pu-choix=vente]'); await p.waitForFunction(() => true); await p.waitForTimeout(300);
  assert.deepEqual(etat.telephones[0].choix, EVENEMENTS.filter(e => !['avis', 'vente'].includes(e)));
  await p.selectOption('[data-pu-seuil]', '20'); await p.waitForTimeout(150); assert.deepEqual(corps.at(-1), { action: 'seuil', seuil: 20 });
  await p.click('[data-pu-choix=presque]'); assert.equal(await p.isVisible('[data-pu-seuil]'), false); await p.waitForTimeout(200);
  panne = true; await p.click('[data-pu-choix=message]'); await p.waitForFunction(() => document.querySelector('[data-pu-choix=message]').getAttribute('aria-checked') === 'true');
  assert.ok(etat.telephones[0].choix.includes('message')); assert.deepEqual(p.errs, []); await p.context().close();
});

test('couper : serveur et navigateur ; un autre téléphone se retire après confirmation', async () => {
  const { p, corps } = await ouvrir({ permission: 'granted', telephones: [moi(), { ...moi(), id: 'b'.repeat(24), appareil: 'iPhone, Safari' }], attendre: '[data-pu-choix]' });
  p.on('dialog', d => d.accept()); await p.click('[data-pu-oter]'); await p.waitForSelector('[data-pu-oter]', { state: 'detached' });
  assert.deepEqual(corps.at(-1), { action: 'retirer', id: 'b'.repeat(24) });
  await p.click('[data-pu-couper]'); await p.waitForSelector('[data-pu-activer]');
  assert.deepEqual(corps.at(-1), { action: 'retirer', id: ID }); assert.equal(await p.evaluate(() => window.__desabonne), 1); await p.context().close();
});

test('bloqué, iPhone sans appli, navigateur sans push : chacun son explication, pas de bouton mort', async () => {
  const a = await ouvrir({ permission: 'denied' }); assert.match(await a.p.textContent('[data-pu-refusee]'), /bloque/); assert.equal(await a.p.locator('[data-pu-activer]').count(), 0); await a.p.context().close();
  const sans = "delete window.PushManager;";
  const c = await ouvrir({ avant: sans }); assert.match(await c.p.textContent('[data-pu-non]'), /Chrome/); await c.p.context().close();
  const i = await ouvrir({ avant: sans + "Object.defineProperty(navigator,'userAgent',{get:()=>'iPhone'});" }); assert.match(await i.p.textContent('[data-pu-non]'), /écran d’accueil/); await i.p.context().close();
});

for (const largeur of [360, 1280]) test(`rien ne déborde, cibles de 44 px (${largeur})`, async () => {
  const { p } = await ouvrir({ permission: 'granted', telephones: [moi(), { ...moi(), id: 'c'.repeat(24) }], largeur, attendre: '[data-pu-choix]' });
  const d = await p.evaluate(() => ({ deb: document.documentElement.scrollWidth - innerWidth, petits: [...document.querySelectorAll('[data-pu] :is(button,select)')].filter(x => x.offsetWidth && (x.getBoundingClientRect().height < 44)).map(x => x.outerHTML.slice(0, 90)) }));
  assert.deepEqual(d, { deb: 0, petits: [] }); await p.context().close();
});

test('retiré depuis un autre appareil : à l’ouverture, il s’efface au lieu de revenir', async () => {
  const { p, corps } = await ouvrir({ permission: 'granted', telephones: [], statut: c => (c.action === 'renouveler' ? 404 : 0) });
  await p.evaluate(async id => { localStorage.setItem('mk-admin-push', JSON.stringify({ id, le: 0 })); await (await import([...document.querySelectorAll('link[href*="/push.js"]')][0]?.href || performance.getEntriesByType('resource').find(r => /\/push\.js/.test(r.name)).name)).entretenir(() => localStorage.getItem('makena_admin_token')); }, ID);
  assert.equal(corps.at(-1).action, 'renouveler'); assert.equal(corps.at(-1).id, ID); assert.equal(await p.evaluate(() => localStorage.getItem('mk-admin-push')), null); assert.equal(await p.evaluate(() => window.__desabonne), 1); await p.context().close();
});

test('déconnexion voulue : le téléphone est retiré ; adresse d’une notification ouverte : bon écran', async () => {
  const { p, corps } = await ouvrir({ permission: 'granted', telephones: [moi()], attendre: '[data-pu-choix]' });
  await p.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'ad:ouvrir', hash: '#/avis' } }))); await p.waitForFunction(() => location.hash === '#/avis');
  await p.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'ad:ouvrir', hash: 'javascript:1' } }))); assert.equal(await p.evaluate(() => location.hash), '#/avis');
  await p.evaluate(() => { localStorage.setItem('mk-admin-push', '{"choix":["vente"],"le":9e15}'); document.querySelector('[data-ad-sortir]').click(); });
  for (let n = 0; n < 40 && !corps.length; n++) await p.waitForTimeout(50);
  assert.deepEqual(corps.at(-1), { action: 'retirer', id: ID }); assert.equal(await p.evaluate(() => localStorage.getItem('mk-admin-push')), null); assert.deepEqual(p.errs, []); await p.context().close();
});
