// Sécurité : limites de débit par adresse réelle, jeton partenaire, auto-parrainage, CSP des scripts, identifiants piégés, caractères de contrôle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
import page from '../netlify/functions/page.mjs';

const require = createRequire(import.meta.url);
fauxModule('stripe', function Stripe() { return {}; });
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const muet = async f => { const e = console.error, w = console.warn, l = console.log; console.error = console.warn = console.log = () => {}; try { return await f(); } finally { console.error = e; console.warn = w; console.log = l; } };
const post = (corps, entetes = {}) => ({ httpMethod: 'POST', headers: entetes, body: JSON.stringify(corps), queryStringParameters: {} });
const ip = (n, faux) => ({ 'x-nf-client-connection-ip': n, ...(faux ? { 'x-forwarded-for': faux } : {}) });

for (const [nom, max] of [['contact-message', 5], ['ambassador-apply', 5], ['trip-interest', 10], ['trip-booking-checkout', 10]]) {
  test(`${nom} : au-delà de ${max} envois en 10 minutes depuis la même adresse, 429 ; une autre adresse passe`, async () => {
    const { handler } = require(`../netlify/functions/${nom}.js`);
    const statuts = [];
    for (let i = 0; i < max + 1; i++) statuts.push((await muet(() => handler(post({}, ip('203.0.113.7', '10.0.0.' + i))))).statusCode);
    assert.ok(statuts.slice(0, max).every(s => s !== 429), `les ${max} premiers passent (${statuts})`);
    assert.equal(statuts[max], 429, `l’en-tête x-forwarded-for inventé ne contourne pas la limite (${statuts})`);
    assert.notEqual((await muet(() => handler(post({}, ip('203.0.113.8'))))).statusCode, 429);
  });
}

test('limite : la mémoire est bornée et les entrées expirées sont purgées', () => {
  const { creerLimite } = require('../netlify/functions/lib/limite.js');
  const l = creerLimite({ max: 2, fenetreMs: 1000, plafond: 100 });
  let t = 0;
  for (let i = 0; i < 500; i++) l.noter('c' + i, t);
  assert.ok(l.taille() <= 100, `au plus 100 clés gardées (${l.taille()})`);
  l.noter('x', t); l.noter('x', t);
  assert.equal(l.bloque('x', t), true);
  t = 2000;
  assert.equal(l.bloque('x', t), false, 'la fenêtre passée, la clé est libérée');
  l.noter('y', t);
  assert.ok(l.taille() <= 2, `les entrées expirées sont retirées (${l.taille()})`);
});

test('limite : l’adresse retenue est celle que Netlify fournit, pas un en-tête que le visiteur écrit', () => {
  const { ipClient } = require('../netlify/functions/lib/limite.js');
  assert.equal(ipClient({ headers: { 'X-Nf-Client-Connection-Ip': '198.51.100.4', 'x-forwarded-for': '1.2.3.4' } }), '198.51.100.4');
  assert.equal(ipClient({ headers: { 'client-ip': '198.51.100.5', 'x-forwarded-for': '1.2.3.4' } }), '198.51.100.5');
  assert.equal(ipClient({ headers: {} }), '');
});

test('connexion admin : faire tourner x-forwarded-for ne remet pas le compteur à zéro ; un nom visé depuis beaucoup d’adresses finit bloqué', async () => {
  process.env.ADMIN_SESSION_SECRET = 'secret-de-test-assez-long';
  utiliserBase(fausseBase({ app_settings: [] }));
  try {
    const { handler } = require('../netlify/functions/admin-login.js');
    const essai = (nom, entetes) => muet(() => handler(post({ username: nom, password: 'faux-mot-de-passe' }, entetes)));
    const statuts = [];
    for (let i = 0; i < 9; i++) statuts.push((await essai('lionel', ip('203.0.113.20', '10.1.0.' + i))).statusCode);
    assert.deepEqual(statuts.slice(0, 8), Array(8).fill(401));
    assert.equal(statuts[8], 429);
    const autres = [];
    for (let i = 0; i < 40; i++) autres.push((await essai('visee', ip('198.51.100.' + i))).statusCode);
    assert.equal(autres[0], 401);
    assert.equal(autres[39], 429, 'le nom est protégé même quand chaque essai vient d’une adresse différente');
  } finally { delete process.env.ADMIN_SESSION_SECRET; }
});

test('ventes partenaire : le code n’est accepté que dans l’en-tête, jamais dans l’adresse ; pas d’ouverture à tous les sites', async () => {
  process.env.AFRISKII_PARTNER_TOKEN = 'bon-code';
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  utiliserBase(fausseBase({ event_orders: [], event_tickets: [], trip_bookings: [] }));
  try {
    const { handler } = require('../netlify/functions/admin-afriskii-orders.js');
    const dansAdresse = await muet(() => handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { token: 'bon-code' } }));
    assert.equal(dansAdresse.statusCode, 401, 'un code dans l’adresse finit dans les journaux et l’historique');
    const mauvais = await muet(() => handler({ httpMethod: 'GET', headers: { 'x-partner-token': 'bon-codf' }, queryStringParameters: {} }));
    assert.equal(mauvais.statusCode, 401);
    const bon = await muet(() => handler({ httpMethod: 'GET', headers: { 'x-partner-token': 'bon-code' }, queryStringParameters: {} }));
    assert.equal(bon.statusCode, 200);
    assert.notEqual((bon.headers || {})['Access-Control-Allow-Origin'], '*');
  } finally { delete process.env.AFRISKII_PARTNER_TOKEN; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; }
});

test('auto-parrainage : un ambassadeur qui achète avec son propre code ne gagne aucune commission', async () => {
  const { recordAmbassadorSale } = require('../netlify/functions/lib/process-checkout-session.js');
  const tables = () => ({ ambassador_applications: [{ id: 'a1', status: 'approved', discount_code: 'KOFI10', email: 'kofi@example.com' }], ambassador_sales: [] });
  const session = (email, o = {}) => ({ id: 'cs_' + email, amount_total: 5000, created: 1700000000, metadata: {}, customer_details: { email, name: 'X' }, ...o });
  const promo = { total_details: { breakdown: { discounts: [{ amount: 500, discount: { promotion_code: { code: 'kofi10' } } }] } } };
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  try {
    let base = fausseBase(tables(), { reel: true }); utiliserBase(base);
    await recordAmbassadorSale({}, session(' Kofi@Example.com ', promo), { tickets: [] });
    assert.equal(base.tables.ambassador_sales.length, 0, 'code promo : sa propre adresse');
    await recordAmbassadorSale({}, session('kofi@example.com', { metadata: { referral_code: 'KOFI10' } }), { tickets: [] });
    assert.equal(base.tables.ambassador_sales.length, 0, 'code de parrainage : sa propre adresse');
    await recordAmbassadorSale({}, session('ada@example.com', promo), { tickets: [] });
    await recordAmbassadorSale({}, session('bea@example.com', { metadata: { referral_code: 'KOFI10' } }), { tickets: [] });
    assert.equal(base.tables.ambassador_sales.length, 2, 'les ventes à d’autres acheteurs restent comptées');
  } finally { delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; }
});

test('pages du site : la CSP n’autorise que les scripts du site, de Stripe et de Plausible', async () => {
  for (const chemin of ['/', '/portimao', '/contact', '/trips']) {
    const r = await page(new Request('https://makenaevents.com' + chemin), {}, async () => null);
    const csp = r.headers.get('content-security-policy') || '';
    const d = Object.fromEntries(csp.split(';').map(x => x.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
    assert.ok(d['script-src'], `${chemin} : script-src présent (${csp})`);
    /* Plausible passe par notre domaine (/stats/) : seuls le site, l'empreinte du script du thème, Stripe et le pixel Meta (chargé après accord) */
    assert.deepEqual(d['script-src'].filter(x => !x.startsWith("'sha256-")).sort(), ["'self'", 'https://js.stripe.com', 'https://connect.facebook.net'].sort());
    assert.equal(d['script-src'].filter(x => x.startsWith("'sha256-")).length, 1);
    assert.deepEqual(d['form-action'], ["'self'", 'https://checkout.stripe.com']);
    const html = await r.text();
    for (const m of html.matchAll(/<script[^>]*\bsrc="(https?:[^"]+)"/g)) assert.ok(/^https:\/\/js\.stripe\.com\//.test(m[1]), `${chemin} : ${m[1]} hors CSP`);
    assert.ok(!/\son[a-z]+="/.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), `${chemin} : aucun gestionnaire inline`);
  }
});

test('catalogue : un identifiant comme « constructor » ou « __proto__ » n’est pas un billet', () => {
  const { getTicketDefinition } = require('../netlify/functions/lib/ticket-catalog.js');
  for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '']) assert.equal(getTicketDefinition(id), null, id);
});

test('contact : les retours à la ligne et caractères de contrôle du nom n’entrent pas dans l’objet de l’e-mail', async () => {
  process.env.RESEND_API_KEY = 're'; process.env.TICKET_FROM_EMAIL = 'tickets@makenaevents.com';
  utiliserBase(fausseBase({ app_settings: [] }));
  const vrai = globalThis.fetch; let envoi;
  globalThis.fetch = async (u, o) => { if (String(u).includes('resend')) envoi = JSON.parse(o.body); return new Response('{"id":"e"}', { status: 200 }); };
  try {
    const { handler } = require('../netlify/functions/contact-message.js');
    const r = await muet(() => handler(post({ name: 'Ada\r\nBcc: tous@example.com\u0000\u2028X', email: 'ada@example.com', topic: 'other', message: 'Un message assez long pour passer la validation du formulaire.' }, ip('203.0.113.99'))));
    assert.equal(r.statusCode, 200, r.body);
    assert.ok(envoi, 'e-mail envoyé');
    assert.ok(!/[\u0000-\u001f\u007f\u2028\u2029]/.test(envoi.subject), JSON.stringify(envoi.subject));
    assert.match(envoi.subject, /Ada Bcc: tous@example\.com X$/);
  } finally { globalThis.fetch = vrai; delete process.env.RESEND_API_KEY; delete process.env.TICKET_FROM_EMAIL; }
});
