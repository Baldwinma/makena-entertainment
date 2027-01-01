// Devise du paiement : les prix en euros passent en dollars seulement pour un acheteur aux États-Unis (Klarna, Cash App),
// réglable par destination dans l'admin ; les autres paient le prix affiché, en euros.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';
import { REGLAGES } from '../netlify/functions/lib/site/reglages.mjs';

const sessions = [], coupons = [];
fauxModule('stripe', function Stripe() {
  return {
    checkout: { sessions: { create: async s => { sessions.push(s); return { id: 'cs_' + sessions.length, client_secret: 'sec' }; }, expire: async id => ({ id }) } },
    coupons: { create: async c => { coupons.push(c); return { id: 'co_' + coupons.length, ...c }; } },
    promotionCodes: { list: async () => ({ data: [] }) },
  };
});
const require = createRequire(import.meta.url);
const pd = require('../netlify/functions/lib/paiement-devise.js');
const promo = require('../netlify/functions/lib/codes-promo.js');
const TAUX = 0.8; // 1 $ = 0,80 €
const US = { 'x-country': 'US' }, FR = { 'x-country': 'FR' };
const regle = o => ({ destination: 'portimao', actif: true, marge: 0, billets: ['pt27_welcome_party'], ...o });
const LIGNE = [{ ticketId: 'pt27_welcome_party', quantity: 2 }];

async function appeler(fonction, corps, { headers = {}, regles = [], codes = [], panne = false } = {}) {
  Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk', STRIPE_PUBLISHABLE_KEY: 'pk', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', SITE_URL: 'https://makenaevents.com' });
  sessions.length = 0; coupons.length = 0;
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-02T12:00:00Z') });
  utiliserBase(fausseBase({ event_tickets: [], event_ticket_reservations: [], ticket_config_overrides: [], ambassador_applications: [],
    app_settings: [{ key: pd.CLE, value: panne ? '{illisible' : JSON.stringify({ regles }) }, { key: promo.CLE, value: JSON.stringify({ codes }) }] }));
  const vrai = globalThis.fetch;
  globalThis.fetch = async u => new Response(String(u).includes('er-api') ? JSON.stringify({ result: 'success', rates: { USD: 1, EUR: TAUX, GBP: .79, CAD: 1.36, CHF: .89 } }) : '[]');
  const err = console.error; console.error = () => {};
  try { const r = await require(`../netlify/functions/${fonction}.js`).handler({ httpMethod: 'POST', headers, body: JSON.stringify(corps) }); return { statut: r.statusCode, corps: JSON.parse(r.body) }; }
  finally { globalThis.fetch = vrai; console.error = err; mock.timers.reset(); }
}
const payer = (o = {}, corps = {}) => appeler('create-checkout-session', { items: LIGNE, ...corps }, o);
const devises = () => [...new Set(sessions[0].line_items.map(l => l.price_data.currency))];
const total = () => sessions[0].line_items.reduce((t, l) => t + l.price_data.unit_amount * l.quantity, 0);

test('pays : adresse de connexion d’abord, fuseau horaire seulement à défaut', () => {
  const geo = c => ({ 'x-nf-geo': Buffer.from(JSON.stringify({ country: { code: c } })).toString('base64') });
  assert.equal(pd.estAmericain(US), true);
  assert.equal(pd.estAmericain(geo('US')), true);
  assert.equal(pd.estAmericain(geo('CA'), 'America/New_York'), false);
  assert.equal(pd.estAmericain(FR, 'America/Chicago'), false);
  assert.equal(pd.estAmericain({ 'x-nf-geo': '%%%' }, 'America/Chicago'), true);
  for (const z of ['America/New_York', 'America/Indiana/Knox', 'Pacific/Honolulu']) assert.equal(pd.estAmericain({}, z), true, z);
  for (const z of ['America/Toronto', 'America/Sao_Paulo', 'America/Mexico_City', 'Europe/Paris', '', undefined, 4]) assert.equal(pd.estAmericain({}, z), false, String(z));
});

test('États-Unis : dollars au taux du jour, frais compris ; ailleurs : euros', async () => {
  assert.equal((await payer({ headers: FR }, { tz: 'America/New_York' })).statut, 200);
  assert.deepEqual(devises(), ['eur']);
  const eur = sessions[0].line_items[0].price_data.unit_amount;
  assert.equal((await payer({ headers: US })).statut, 200);
  assert.deepEqual(devises(), ['usd']);
  assert.equal(sessions[0].line_items[0].price_data.unit_amount, Math.round(eur / TAUX));
  await payer({}, { tz: 'America/Toronto', pays_client: 'US' });
  assert.deepEqual(devises(), ['eur'], 'le Canada paie en euros, même avec une ancienne page');
});

test('réglage de la destination : coupé = euros pour tous ; marge ajoutée au prix en dollars', async () => {
  await payer({ headers: US, regles: [regle({ actif: false })] });
  assert.deepEqual(devises(), ['eur']);
  const eur = sessions[0].line_items[0].price_data.unit_amount;
  await payer({ headers: US, regles: [regle({ marge: 2 })] });
  assert.equal(sessions[0].line_items[0].price_data.unit_amount, Math.round(eur / TAUX * 1.02));
  await payer({ headers: US, regles: [regle({ actif: false, destination: 'paris', billets: ['autre'] })] });
  assert.deepEqual(devises(), ['usd'], 'une autre destination ne change rien ici');
  await payer({ headers: US, panne: true });
  assert.deepEqual(devises(), ['eur'], 'réglage illisible : le prix affiché, en euros');
});

test('code promo : la remise suit la devise, et 100 % reste gratuit', async () => {
  const code = valeur => ({ code: 'FETE', actif: true, type: 'pourcentage', valeur, portee: 'tout', pass: true, destinations: [], billets: [] });
  const corps = { referralCode: 'FETE', codeSaisi: true };
  const r = await payer({ headers: US, codes: [code(20)] }, corps);
  assert.equal(r.statut, 200, JSON.stringify(r.corps));
  assert.deepEqual(devises(), ['usd']);
  const brut = sessions[0].line_items[0].price_data.unit_amount * 2;
  assert.equal(coupons[0].currency, 'usd');
  assert.ok(Math.abs(coupons[0].amount_off - brut * .2) <= 1, `${coupons[0].amount_off} / ${brut}`);
  assert.equal(sessions[0].metadata.promo_remise, String(coupons[0].amount_off));
  /* remise en euros qui couvre tout : zéro en dollars aussi, donc aucun frais de carte */
  const entier = await payer({ headers: US, codes: [{ ...code(1), type: 'montant', valeur: 5000 }] }, corps);
  assert.equal(entier.statut, 200, JSON.stringify(entier.corps));
  assert.equal(coupons[0].amount_off, total());
  assert.equal(sessions[0].line_items.length, 1);
});

test('panier : le total annoncé en dollars est celui du paiement ; rien hors des États-Unis', async () => {
  const a = await appeler('paiement-fois-apercu', { items: LIGNE }, { headers: US });
  await payer({ headers: US });
  assert.equal(a.corps.dollars.total, total());
  assert.ok(a.corps.dollars.base > 0 && a.corps.dollars.base < a.corps.dollars.total);
  assert.deepEqual((await appeler('paiement-fois-apercu', { items: LIGNE }, { headers: FR })).corps, { offert: false });
  assert.deepEqual((await appeler('paiement-fois-apercu', { items: LIGNE }, { headers: US, regles: [regle({ actif: false })] })).corps, { offert: false });
});

test('admin : marge de 0 à 5 %, une règle par destination', () => {
  const { erreurs, defauts } = REGLAGES.paiement_devises;
  assert.deepEqual(defauts(), { regles: [] });
  assert.deepEqual(erreurs({ regles: [regle({ marge: 2.5 })] }), []);
  assert.deepEqual(erreurs({ regles: [regle({ marge: 9 }), regle({ marge: -1 })] }).map(e => e.champ), ['regles[0].marge', 'regles[1].marge']);
});
