// Après l'achat : page de succès, e-mail, page billet et renvoi depuis l'admin montrent le nom affiché de la soirée ;
// la base garde le nom du catalogue (stocks, listes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

let SESSION;
fauxModule('stripe', function Stripe() { return { checkout: { sessions: { retrieve: async () => SESSION } } }; });
fauxModule('qrcode', { toBuffer: async () => Buffer.from('qr'), toDataURL: async () => 'data:' });
const require = createRequire(import.meta.url);

const portimao = JSON.parse(readFileSync(new URL('../donnees/pages/portimao.json', import.meta.url), 'utf8'));
/* soirée renommée dans sa page (source du programme du site) ; la ligne du programme suit */
const sunday = JSON.parse(readFileSync(new URL('../donnees/pages/portimao-2027-sunday-funday.json', import.meta.url), 'utf8'));
const reglages = { 'site:page:en:portimao': { ...portimao, evenements: portimao.evenements.map(e => e.billet_id === 'pt27_sunday_funday' ? { ...e, nom: 'Old School Music Party' } : e) },
  'site:page:en:portimao-2027-sunday-funday': { ...sunday, nom: 'Old School Music Party' } };
const envois = [];
function reseau() {
  const vrai = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    if (String(url).includes('api.resend.com')) { envois.push(JSON.parse(o.body)); return new Response(JSON.stringify({ id: 'em' })); }
    const k = decodeURIComponent(String(url).split('key=eq.')[1] || '');
    return new Response(JSON.stringify(reglages[k] ? [{ value: JSON.stringify(reglages[k]) }] : []));
  };
  return () => { globalThis.fetch = vrai; };
}
const env = () => Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk_test', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', RESEND_API_KEY: 're_test', SITE_URL: 'https://makenaevents.com' });
const muet = async f => { const l = console.log, e = console.error; console.log = () => {}; console.error = () => {}; try { return await f(); } finally { console.log = l; console.error = e; } };

test('page de succès et e-mail : nom affiché ; billet en base : nom du catalogue + identifiant', async () => {
  env(); envois.length = 0;
  const base = fausseBase({ event_orders: [], event_tickets: [], app_settings: [], ambassador_sales: [], event_ticket_reservations: [] }, { reel: true });
  utiliserBase(base);
  SESSION = { id: 'cs_test_NOMS01', payment_status: 'paid', created: 1760000000, amount_total: 4000, currency: 'eur', metadata: {},
    customer_details: { email: 'ada@example.com', name: 'Ada' },
    line_items: { data: [{ description: 'Old School Music Party', quantity: 1, amount_subtotal: 4000, amount_total: 4000,
      price: { unit_amount: 4000, product: { name: 'Old School Music Party', metadata: { ticket_id: 'pt27_sunday_funday' } } } }] } };
  const remettre = reseau();
  try {
    const r = await muet(() => require('../netlify/functions/get-checkout-session.js').handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { session_id: SESSION.id } }));
    assert.equal(r.statusCode, 200, r.body);
    const corps = JSON.parse(r.body);
    assert.deepEqual(corps.tickets.map(t => t.eventName), ['Old School Music Party']);
    assert.equal(base.tables.event_tickets[0].event_name, 'Sunday Funday');
    assert.equal(base.tables.event_tickets[0].ticket_id, 'pt27_sunday_funday');
    assert.equal(envois.length, 1);
    assert.match(envois[0].subject + envois[0].html, /Old School Music Party/);
    assert.doesNotMatch(envois[0].html, /Sunday Funday/);
  } finally { remettre(); }
});

test('page billet publique : nom affiché', async () => {
  env();
  utiliserBase(fausseBase({ event_tickets: [{ ticket_code: 'MKN-AAAA-01', ticket_id: 'pt27_sunday_funday', event_name: 'Sunday Funday', status: 'valid', checked_in: false }], event_content_overrides: [] }));
  const remettre = reseau();
  try {
    const r = await muet(() => require('../netlify/functions/public-ticket.js').handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { ticket: 'MKN-AAAA-01' } }));
    assert.equal(r.statusCode, 200, r.body);
    assert.equal(JSON.parse(r.body).ticket.eventName, 'Old School Music Party');
  } finally { remettre(); }
});
