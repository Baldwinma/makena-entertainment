// Contrôle de sécurité du 2 janvier 2027 : caisse, noms repris dans les e-mails, double vérification, agents, liens personnels.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
import { serveur, chromium, horsLigne } from './aide.mjs';

const require = createRequire(import.meta.url);
Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://b.test', SUPABASE_SERVICE_ROLE_KEY: 'c', SITE_URL: 'https://x.test', ADMIN_SESSION_SECRET: 'secret-de-test', MK_SOIREES_OUVERTES: '1' });
let n = 0;
fauxModule('stripe', function () { return { promotionCodes: { list: async () => ({ data: [] }) }, checkout: { sessions: { create: async () => ({ id: 'cs_' + ++n, client_secret: 's' }), expire: async () => ({}), retrieve: async () => null } } }; });
const F = f => require('../netlify/functions/' + f);
const neuve = () => { const b = fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], event_orders: [], app_settings: [] }, { reel: true }); utiliserBase(b); return b; };
const poster = async (f, x, ip = '10.9.0.1') => { const r = await F(f).handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': ip }, body: JSON.stringify(x) }); return { code: r.statusCode, ...JSON.parse(r.body) }; };
const WP = { ticketId: 'pt27_welcome_party', quantity: 1 };

test('caisse : corps illisible refusé sans alerte ; un visiteur n’ouvre pas des paiements sans fin', async () => {
  const b = neuve();
  for (const corps of [null, { items: [null] }, { items: [3] }]) assert.equal((await poster('create-checkout-session.js', corps)).code, 400);
  assert.equal(b.tables.app_settings.filter(l => /incident/.test(l.key)).length, 0);
  let bloques = 0;
  for (let i = 0; i < 70; i++) if ((await poster('create-checkout-session.js', { items: [WP] }, '10.9.0.2')).code === 429) bloques++;
  assert.ok(bloques >= 10, `${bloques} refus`);
  assert.equal((await poster('create-checkout-session.js', { items: [WP] }, '10.9.0.3')).code, 200, 'un autre visiteur achète');
});

test('caisse : codes promo essayés au hasard freinés', async () => {
  neuve();
  const codes = [];
  for (let i = 0; i < 18; i++) codes.push((await poster('create-checkout-session.js', { items: [WP], referralCode: 'FAUX' + i, codeSaisi: true }, '10.9.0.4')).code);
  assert.deepEqual(codes.slice(0, 15), Array(15).fill(400)); assert.deepEqual(codes.slice(15), [429, 429, 429]);
});

test('le nombre de places restantes n’est jamais donné', async () => {
  const b = neuve(), ts = F('lib/ticket-catalog.js').getTicketDefinition('pt27_welcome_party').tiers;
  for (const t of ts) for (let i = 0; i < t.capacity - (t === ts.at(-1) ? 7 : 0); i++) b.tables.event_tickets.push({ ticket_code: t.id + i, ticket_id: 'pt27_welcome_party', ticket_tier_id: t.id, event_name: 'Welcome Party', status: 'valid' });
  for (const r of [await poster('create-checkout-session.js', { items: [{ ...WP, quantity: 10 }] }, '10.9.0.5'),
    await poster('create-checkout-session.js', { items: [{ ticketId: 'pt27_pass_3', quantity: 9 }], packageEvents: { pt27_pass_3: ['pt27_welcome_party', 'pt27_brunch_day_party_june_6', 'pt27_brunch_day_party_june_6'] } }, '10.9.0.5'),
    await poster('groupe-creer.js', { ticketId: 'pt27_welcome_party', organisateur: { nom: 'Ana', email: 'a@ex.com' }, amis: Array.from({ length: 9 }, (_, i) => ({ nom: 'Bob', email: `b${i}@ex.com` })) }, '10.9.0.5')]) {
    assert.equal(r.code, 409, r.error); assert.match(r.error, /Not enough/); assert.doesNotMatch(r.error, /\d/);
  }
});

test('noms repris dans un e-mail : ni lien ni domaine, même déguisé ; les vrais noms passent', () => {
  const { nomSuspect } = F('lib/noms.js');
  for (const x of ['Refund: makena-refund.de', 'makena-refund.de', 'go evil．live now', 'x@y', 'a/b', 'evil.com', 'dr.evil.com', 'St.pay-now.de']) assert.ok(nomSuspect(x), x);
  for (const x of ['Ana', 'J.R. Smith', 'St. John', "O'Neil", 'Anne-Marie', 'José', 'Mbaye D.', '李雷', 'St.John', 'Ma.Teresa', 'Dr.Dre', '\u200FAhmed']) assert.ok(!nomSuspect(x), x);
});

test('double vérification : un code envoyé plusieurs fois au même instant ne sert qu’une fois', async () => {
  neuve(); const df = F('lib/deux-facteurs.js');
  const secret = df.nouveauSecret(), secours = df.nouveauxSecours();
  await df.ecrire('patron', secret, -1, secours.map(df.empreinteSecours));
  for (const code of [df.totp(secret), secours[0]]) {
    const lus = await Promise.all([1, 2, 3].map(() => df.lire('patron')));
    const r = await Promise.all(lus.map(l => df.controlerConnexion('patron', l, code)));
    assert.equal(r.filter(Boolean).length, 1, String(code.length));
  }
  assert.equal((await df.lire('patron')).secours.length, 7);
});

test('agent : un lien vers un autre site est refusé, les liens de la maison et ceux déjà là passent', async () => {
  const { liensAjoutes, champsSensiblesChanges } = await import('../netlify/functions/lib/site/agent.mjs');
  const avant = { bouton: { href: '/portimao' }, credit: 'https://photo.example/x' };
  assert.deepEqual(liensAjoutes(avant, { ...avant, bouton: { href: 'https://www.makenaevents.com/trips' }, image: 'https://abc.supabase.co/storage/v1/object/public/site/a.jpg' }), []);
  assert.deepEqual(liensAjoutes(avant, { ...avant, texte: 'Visit https://makenaevents.com. Or https://www.instagram.com/makena!' }), []);
  assert.deepEqual(liensAjoutes(avant, { ...avant, bouton: { href: 'https://evil.example/pay' } }), ['https://evil.example/pay']);
  assert.deepEqual(liensAjoutes(avant, { ...avant, texte: 'go //evil.example/x' }), ['//evil.example/x']);
  assert.deepEqual(liensAjoutes(avant, { ...avant, x: '/\\evil.example', y: 'mailto:pay@evil.example', z: 'https://youtu.be/abc' }).length, 2);
  assert.deepEqual(champsSensiblesChanges({ tarifs: { reservation: { sejour: 'a' } } }, { tarifs: { reservation: { sejour: 'b' } } }), ['tarifs.reservation']);
});

test('e-mail d’agent et CSV : formes contournées refusées', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../assets/admin/dom.js', import.meta.url), 'utf8');
  const celluleCsv = new Function('return ' + src.match(/export const celluleCsv = (.*);\n/)[1])();
  assert.equal(celluleCsv('x;=HYPERLINK(1);y'), `"x;'=HYPERLINK(1);y"`); assert.equal(celluleCsv('a; b'), '"a; b"');
});

test('option ski d’un voyage : prix de la Billetterie affiché, le même qu’au paiement ; fermée, elle n’est plus proposée', async () => {
  const fins = F('lib/fin-releases.js'), { rendre } = await import('../netlify/functions/lib/site/modeles/reservation.mjs'), trips = F('lib/trips.js');
  const code = Object.keys(trips.TRIP_CONFIGS).find(k => trips.TRIP_CONFIGS[k].addOnTicket), { readFileSync, readdirSync } = await import('node:fs');
  const pages = new URL('../donnees/pages/', import.meta.url), f = readdirSync(pages).filter(x => x.endsWith('.json')).map(x => JSON.parse(readFileSync(new URL(x, pages), 'utf8'))).find(x => (x.sejour || x.contenu?.sejour) === code);
  const d = f.contenu || f, prix = (cents, capacity) => { fins.definirPrix([{ ticket_id: 'afriskii_ski_pass', tier_id: 'tier_1', price_cents: cents, capacity }]); return JSON.stringify(rendre(d, {})).match(/"ski\\*":(null|\{\\*"prix\\*":(\d+))/); };
  try { assert.equal(prix(30000, null)[2], '30000'); assert.equal(prix(30000, 0)[1], 'null'); } finally { fins.definirPrix([]); }
});

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

test('liens personnels : le code du billet, du groupe, de la commande ou de l’avis ne part jamais chez un tiers', async () => {
  for (const [chemin, prive] of [['/ticket?ticket=SECRET9', 1], ['/groupe?g=abcdefabcdef&t=SECRET9SECRET9SECRET9', 1], ['/portimao?avis=SECRET9.B.C', 1], ['/checkout-success?session_id=cs_SECRET9', 0], ['/portimao?utm_source=ig', 0], ['/portimao?booking=success&ref=MK1&session_id=cs_SECRET9', 0]]) {
    const ctx = await b.newContext({ viewport: { width: 375, height: 800 } }); await horsLigne(ctx);
    const p = await ctx.newPage(), stats = [];
    await ctx.route('**/stats/js/script.js*', async r => { stats.push(await r.request().frame().evaluate(() => location.href).catch(() => '')); return r.fulfill({ contentType: 'text/javascript', body: 'window.__vu=location.href' }); });
    await ctx.route('**/connect.facebook.net/**', r => r.fulfill({ contentType: 'text/javascript', body: 'window.__fb=location.href' }));
    await ctx.route('**/.netlify/functions/get-checkout-session*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ order: { quantity: 1, recu: new URL(r.request().url()).search }, tickets: [] }) }));
    await p.addInitScript(() => { delete URLSearchParams.prototype.size; }); /* iPhone d'avant iOS 17 : pas de .size */
    await p.addInitScript(() => localStorage.setItem('mk-cookies', JSON.stringify({ c: 'oui', t: Date.now() })));
    await p.goto(srv.url + chemin);
    await p.waitForFunction(attendu => attendu || window.__vu, prive); await p.waitForTimeout(prive ? 2500 : 300);
    const vu = await p.evaluate(() => ({ stats: window.__vu || '', fb: window.__fb || '', corps: window.mkMetaCorps ? window.mkMetaCorps()?.page : '' }));
    assert.doesNotMatch(JSON.stringify(vu), /SECRET9/, chemin);
    if (prive) assert.equal(vu.stats + vu.fb, '', chemin); else assert.ok(vu.stats, chemin);
    if (/booking/.test(chemin)) assert.equal(p.url(), srv.url + '/portimao?booking=success&ref=MK1');
    else if (/session_id/.test(chemin)) {
      await p.waitForFunction(() => /Thank you/i.test(document.body.textContent));
      assert.doesNotMatch(p.url(), /SECRET9/); await p.reload();
      await p.waitForFunction(() => /Thank you/i.test(document.body.textContent)); /* rechargée : la commande est toujours là */
    } else if (!/avis/.test(chemin)) assert.equal(p.url(), srv.url + chemin); /* le lien d’avis se retire seul (avis.js) */
    await ctx.close();
  }
});
