// L5 : session de paiement expirée (panier abandonné) → un e-mail de relance, seulement si la personne a accepté les
// e-mails promotionnels dans Stripe, a laissé son e-mail et n'a pas payé depuis. Lien vers le site (panier gardé sur
// l'appareil), jamais le lien de reprise Stripe : il contournerait la réservation des places.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
fauxModule('stripe', function Stripe() { return { webhooks: { constructEvent: raw => JSON.parse(raw) } }; });
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr') });
const env = () => Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'wh', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', RESEND_API_KEY: 're', TICKET_FROM_EMAIL: 'tickets@makenaevents.com', URL: 'https://makenaevents.com' });
const webhook = async s => require('../netlify/functions/stripe-webhook.js').handler({ httpMethod: 'POST', headers: { 'stripe-signature': 's' }, body: JSON.stringify({ type: 'checkout.session.expired', data: { object: s } }) });
const SESSION = (o = {}) => ({ id: 'cs_exp_1', mode: 'payment', created: 1765000000, consent: { promotions: 'opt_in' }, customer_details: { email: 'ana@x.io', name: 'Ana Lima' }, metadata: { cart: 'true', quantity: '2' }, ...o });

async function avecEnvois(f, { reponse = 200 } = {}) {
  env(); const vrai = globalThis.fetch; const envois = []; const log = console.log; console.log = () => {};
  globalThis.fetch = async (u, o) => { envois.push({ url: String(u), corps: JSON.parse(o.body), cle: o.headers['Idempotency-Key'] }); return new Response('{}', { status: reponse }); };
  try { return await f(envois); } finally { globalThis.fetch = vrai; console.log = log; }
}

test('accord donné, pas de paiement depuis : un e-mail avec un lien qui rouvre le panier, clé anti-doublon', async () => {
  utiliserBase(fausseBase({ event_orders: [], app_settings: [] }));
  await avecEnvois(async envois => {
    const r = await webhook(SESSION());
    assert.equal(r.statusCode, 200);
    assert.equal(envois.length, 1);
    assert.match(envois[0].url, /api\.resend\.com/);
    assert.deepEqual([].concat(envois[0].corps.to), ['ana@x.io']);
    assert.equal(envois[0].cle, 'panier-cs_exp_1');
    assert.match(envois[0].corps.html, /https:\/\/makenaevents\.com\/#panier/);
    assert.match(envois[0].corps.html, /Ana/);
    assert.ok(!/checkout\.stripe\.com|recovery/i.test(envois[0].corps.html));
  });
});

test('pas d’e-mail : sans accord, sans e-mail, séjour, ou déjà payé depuis', async () => {
  const cas = [
    [SESSION({ consent: { promotions: 'opt_out' } }), []],
    [SESSION({ consent: null }), []],
    [SESSION({ customer_details: { email: null } }), []],
    [SESSION({ metadata: { booking_type: 'trip', booking_id: 'b1' } }), []],
    [SESSION(), [{ customer_email: 'ana@x.io', payment_status: 'paid', purchased_at: new Date(1765000500 * 1000).toISOString() }]],
  ];
  for (const [s, commandes] of cas) {
    utiliserBase(fausseBase({ event_orders: commandes, app_settings: [] }));
    await avecEnvois(async envois => {
      const r = await webhook(s);
      assert.equal(r.statusCode, 200);
      assert.equal(envois.length, 0, JSON.stringify(s).slice(0, 120));
    });
  }
});

test('Resend refuse : 500 pour que Stripe réessaie (la clé évite le doublon)', async () => {
  utiliserBase(fausseBase({ event_orders: [], app_settings: [] }));
  const err = console.error; console.error = () => {};
  try { await avecEnvois(async () => { assert.equal((await webhook(SESSION())).statusCode, 500); }, { reponse: 500 }); } finally { console.error = err; }
});

test('lien de l’e-mail (/#panier) : le panier gardé sur l’appareil s’ouvre ; panier vide : la page reste normale', async () => {
  const { chromium, serveur, horsLigne } = await import('./aide.mjs');
  const srv = await serveur(); const b = await chromium.launch();
  try {
    for (const [cart, ouvert] of [[[{ ticketId: 'pt27_welcome_party', quantity: 2, name: 'Welcome Party', price: 1500, currency: 'eur' }], true], [[], false]]) {
      const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
      await ctx.route('**/.netlify/functions/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"events":[]}' }));
      await ctx.addInitScript(c => localStorage.setItem('makena_cart', JSON.stringify(c)), cart);
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto(srv.url + '/#panier', { waitUntil: 'load' });
      if (ouvert) await p.locator('.cart-panel--open').waitFor({ timeout: 5000 });
      else { await p.waitForTimeout(600); assert.equal(await p.locator('.cart-panel--open').count(), 0); }
      assert.deepEqual(errs, []);
      await ctx.close();
    }
  } finally { await b.close(); srv.close(); }
});

test('soirées toutes finies depuis : pas de « ton panier t’attend » ; une seule encore à venir suffit', async () => {
  const { relancerPanier } = require('../netlify/functions/lib/relance-panier.js');
  const place = id => ({ stripe_session_id: 'cs_exp_1', ticket_id: id });
  const essai = async (places, quand) => {
    const mails = [], b = fausseBase({ event_orders: [], app_settings: [], event_ticket_reservations: places });
    await relancerPanier(b, SESSION(), async m => { mails.push(m); }, Date.parse(quand));
    return mails.length;
  };
  const soirees = [place('pt27_welcome_party'), place('pt27_closing_night')];
  assert.equal(await essai(soirees.slice(0, 1), '2027-06-06T12:00:00Z'), 0);
  assert.equal(await essai(soirees, '2027-06-06T12:00:00Z'), 1);
  assert.equal(await essai([], '2027-06-06T12:00:00Z'), 1, 'contenu inconnu : comme avant');
});
