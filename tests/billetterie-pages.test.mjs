// Ce que l'Admin change dans la Billetterie se voit sur les pages : soirée créée, release ajoutée, prix modifié.
// Et : soirée reportée, dates du VIP, second paiement perdu, peu de lectures avant le paiement.
import './horloge.mjs';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule, lignesReglages } from './aide-fonctions.mjs';

fauxModule('qrcode', { toBuffer: async () => Buffer.from('x') });
let avantStripe = null, base = null;
fauxModule('stripe', function Stripe() { return { checkout: { sessions: { create: async () => { avantStripe ??= base.journal.length; return { id: 'cs', client_secret: 'x' }; }, retrieve: async () => null, expire: async () => null } }, coupons: { create: async () => ({ id: 'c' }) }, promotionCodes: { list: async () => ({ data: [] }) } }; });
Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'k', RESEND_API_KEY: 'r', TICKET_FROM_EMAIL: 'a@b.co', SITE_URL: 'https://m.test', STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk' });
const require = createRequire(import.meta.url);
const { DEFAUTS, INDEX } = await import('../netlify/functions/lib/site/defauts.gen.mjs');
const { default: page, lecteurSupabase } = await import('../netlify/functions/page.mjs');
const offres = (await import('../netlify/functions/offres.mjs')).default;
const fins = require('../netlify/functions/lib/fin-releases.js'), siteTickets = require('../netlify/functions/lib/site-tickets.js');

const port = structuredClone(DEFAUTS.portimao); port.statut = 'en_vente'; delete port.ouverture;
const neuve = { ...structuredClone(DEFAUTS['portimao-2027-all-white-day']), billet_id: 'site_neuve', nom: 'Brand New Party', landing: true, statut: 'en_vente', date: '2027-06-09' }; delete neuve.ouverture;
const billet = date => ({ id: 'site_neuve', nom: 'Brand New Party', devise: 'eur', date, heure: '10 PM - 4 AM', lieu: 'Portimao', actif: true, paliers: [{ id: 'tier_1', nom: 'Early', prix: 25, capacite: 100 }] });
let reg, prix, panne, mails;
beforeEach(() => {
  fins.definirPrix([]); siteTickets.oublierCache(); panne = false; prix = []; mails = [];
  reg = { 'site:index': [...INDEX, { id: 'neuve', modele: 'evenement', chemin: '/events/neuve', statut: 'publie', titre: 'x' }], 'site:page:en:portimao': port, 'site:page:en:neuve': neuve, 'site:billets': [billet('2027-06-09')] };
});
globalThis.fetch = async (u, o) => {
  if (/resend/.test(String(u))) { mails.push(JSON.parse(o.body)); return new Response('{}'); }
  if (/ticket_config_overrides/.test(String(u))) return panne ? new Response('', { status: 500 }) : new Response(JSON.stringify(prix));
  return new Response(JSON.stringify(lignesReglages(u, reg)));
};
const aller = async chemin => { const r = await page(new Request('https://m.test' + chemin), {}); return { html: await r.text(), cache: r.headers.get('netlify-cdn-cache-control') }; };
const carte = h => { const i = h.indexOf('id="soiree-neuve"'); return h.slice(i, h.indexOf('</article>', i)); };

test('soirée créée dans l’Admin : prix et achat sur la destination, sur sa page et dans le panier', async () => {
  const h = (await aller('/portimao')).html; assert.match(carte(h), /fs-buy/); assert.match(carte(h), /data-prix="2500"/);
  assert.match((await aller('/events/neuve')).html, /data-ticket-id="site_neuve"/);
  assert.ok((await (await offres(new Request('https://m.test/x'), {})).json()).soirees.some(s => s.id === 'site_neuve'));
});

test('prix modifié et release ajoutée : la page les montre ; prix illisibles : page gardée une minute, derniers prix connus', async () => {
  prix = [{ ticket_id: 'site_neuve', tier_id: 'tier_1', price_cents: 3300, capacity: null }];
  reg['site:paliers'] = { pt27_welcome_party: [{ id: 'plus_1', nom: 'Secret Release', montant: 700, capacite: 10 }, { id: 'tier_1', nom: 'GA' }] };
  const h = (await aller('/portimao')).html;
  assert.match(carte(h), /data-prix="3300"/); assert.doesNotMatch(carte(h), /data-prix="2500"/); assert.match(h, /data-t="plus_1"/);
  panne = true;
  const r = await aller('/portimao'); assert.match(carte(r.html), /data-prix="3300"/); assert.match(r.cache, /s-maxage=60\b/);
  assert.equal(JSON.parse(await (async () => { panne = false; return lecteurSupabase()(fins.CLE_PRIX); })()).length, 1);
});

test('soirée reportée : Find my tickets la retrouve, /ticket montre la nouvelle date ; VIP : du premier au dernier jour', async () => {
  reg['site:billets'] = [billet('2027-01-09')];
  const v = (n, d) => ({ ticket_code: 'MKN-ABCDEFGHJK-V' + n, ticket_id: 'p' + n, event_name: 'P' + n, event_date: d, status: 'valid', holder_email: 'z@x.co' });
  utiliserBase(fausseBase({ event_tickets: [v('01', 'June 5, 2027'), v('13', 'June 13, 2027'), v('14', 'June 9, 2027'), { ticket_code: 'MKN-1', ticket_id: 'site_neuve', event_name: 'New', event_date: 'December 30, 2026', status: 'valid', holder_email: 'c@x.co' }], event_content_overrides: [] }));
  const lire = async ticket => JSON.parse((await require('../netlify/functions/public-ticket.js').handler({ httpMethod: 'GET', headers: {}, queryStringParameters: { ticket } })).body).ticket.eventDate;
  assert.equal(await lire('MKN-1'), 'January 9, 2027'); assert.equal(await lire('MKN-ABCDEFGHJK-V'), 'June 5, 2027 – June 13, 2027');
  await require('../netlify/functions/retrouver-billets.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ email: 'c@x.co' }) });
  assert.equal(mails.length, 1); assert.match(mails[0].html, /January 9, 2027/);
});

test('deux paiements perdus à trois heures d’écart : chacun est signalé, une seule fois', async () => {
  const { surveiller } = require('../netlify/functions/surveillance.js'), b = fausseBase({ app_settings: [], event_orders: [], trip_bookings: [] }, { reel: true }), H = 36e5, t0 = Date.parse('2027-01-02T00:00:00Z');
  const s = (id, h) => ({ id, mode: 'payment', created: (t0 + h * H) / 1000, payment_status: 'paid', amount_total: 5000, currency: 'eur', return_url: 'https://m.test/x', metadata: {} }), tous = [s('cs_A', 0), s('cs_B', 3)], dits = [];
  for (let h = 0; h <= 20; h += .25) { const now = new Date(t0 + h * H);
    await surveiller(b, { env: process.env, maintenant: now, charger: async () => {}, chemins: async () => [], lirePage: async () => ({ status: 200, html: '<main>' }), pause: async () => {}, envoyer: async m => { dits.push(['cs_A', 'cs_B'].filter(x => m.html.includes(x)).join()); },
      sessions: async () => tous.filter(x => x.created * 1000 <= +now && x.created * 1000 >= +now - 6 * H) }); }
  assert.deepEqual(dits, ['cs_A', 'cs_A,cs_B']);
});

test('paiement d’un VIP : moins de 15 lectures avant Stripe (74 avant) ; soirée pleine toujours refusée', async () => {
  const tables = plein => ({ event_tickets: [], event_ticket_reservations: [], app_settings: [], ticket_config_overrides: plein ? cat.getTicketTiers(cat.getTicketDefinition('pt27_welcome_party')).map(t => ({ ticket_id: 'pt27_welcome_party', tier_id: t.id, price_cents: t.amount, capacity: 0 })) : [] });
  const cat = require('../netlify/functions/lib/ticket-catalog.js'), vip = cat.listTicketDefinitions().find(d => /^pt27/.test(d.id) && d.toutes).id;
  const payer = async plein => { base = fausseBase(tables(plein), { reel: true }); utiliserBase(base); avantStripe = null; return require('../netlify/functions/create-checkout-session.js').handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify({ items: [{ ticketId: vip, quantity: 1 }] }) }); };
  assert.equal((await payer(false)).statusCode, 200); assert.ok(avantStripe < 15, String(avantStripe));
  const r = await payer(true); assert.equal(r.statusCode, 409); assert.match(r.body, /no longer on sale/);
});
