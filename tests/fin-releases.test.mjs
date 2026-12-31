// Date limite d'une release : une date commune par destination, une date propre ou aucune par billet. Le lendemain à 0 h
// (heure du lieu), la release se ferme et la suivante s'ouvre : même règle pour l'affichage et le paiement.
import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, lignesReglages } from './aide-fonctions.mjs';
const require = createRequire(import.meta.url);
const fr = require('../netlify/functions/lib/fin-releases.js');
const cat = require('../netlify/functions/lib/ticket-catalog.js');
const dispo = require('../netlify/functions/lib/tier-availability.js');

const W = 'pt27_welcome_party', P = 'pt27_pass_3', R = 'pt27_red_flag_party';
const commun = (o = {}) => ({ destination: 'portimao', release: 'Community Release', actif: true, date: '2027-01-31', billets: [W, P, R], ...o });
const poser = (communs = [commun()], propres = []) => fr.definir({ communs, propres });
const tiers = id => cat.getTicketTiers(cat.getTicketDefinition(id));
const calcul = (id, quand, { vendus = [], prix = new Map() } = {}) => dispo.buildAvailability(id, cat.getTicketDefinition(id), vendus, [], prix, 24, new Date(quand));
const AVANT = '2027-01-31T23:59:00Z', APRES = '2027-02-01T00:00:00Z'; /* Lisbonne en hiver = UTC */

beforeEach(() => { fr.definir(null); fr.definirDestinations(null); });
after(() => { fr.definir(null); fr.definirDestinations(null); });

test('sans réglage : rien ne change', () => {
  const a = calcul(W, APRES);
  assert.equal(a.activeTier.id, 'tier_1');
  assert.ok(!('fin' in a.activeTier) && a.tiers.every(t => !t.termine));
});

test('date commune : la release tient jusqu’à minuit au lieu de la soirée, puis la suivante s’ouvre', () => {
  poser();
  const a = calcul(W, AVANT);
  assert.deepEqual([a.activeTier.id, a.activeTier.fin, a.activeTier.finAuj], ['tier_1', '2027-01-31', true]);
  assert.equal(calcul(W, '2027-01-30T12:00:00Z').activeTier.finAuj, false);
  const b = calcul(W, APRES), t = b.tiers[0];
  assert.equal(b.activeTier.name, 'Early Bird');
  assert.deepEqual([t.termine, t.soldOut, t.remaining, t.active, t.sold], [true, true, 0, false, 0], 'plus achetable, et rien n’est compté comme vendu');
  assert.equal(calcul(P, APRES).activeTier.id, 'pass_r2', 'le pass suit aussi');
});

test('fuseau : une soirée à Washington se ferme à minuit là-bas', () => {
  const id = 'dc_welcome_party', d = { ...cat.getTicketDefinition(id), date: 'June 5, 2027' };
  fr.definir({ communs: [commun({ release: d.tiers[0].name, billets: [id] })], propres: [] });
  const quand = q => dispo.buildAvailability(id, d, [], [], new Map(), 24, new Date(q)).activeTier.id;
  assert.equal(quand('2027-02-01T04:59:00Z'), d.tiers[0].id);
  assert.equal(quand('2027-02-01T05:00:00Z'), d.tiers[1].id);
});

test('changement d’heure : minuit local reste juste', () => {
  assert.equal(new Date(fr.instantFin('2027-03-27', 'Europe/Lisbon')).toISOString(), '2027-03-28T00:00:00.000Z');
  assert.equal(new Date(fr.instantFin('2027-03-28', 'Europe/Lisbon')).toISOString(), '2027-03-28T23:00:00.000Z');
  assert.equal(new Date(fr.instantFin('2027-10-30', 'Europe/Paris')).toISOString(), '2027-10-30T22:00:00.000Z');
  assert.equal(new Date(fr.instantFin('2027-03-13', 'America/New_York')).toISOString(), '2027-03-14T05:00:00.000Z');
});

test('réglage individuel : sa date, ou aucune, passe avant la date commune', () => {
  poser([commun()], [{ billet: W, palier: 'tier_1', mode: 'date', date: '2027-02-10' }, { billet: R, palier: 'tier_1', mode: 'aucune', date: null }]);
  assert.equal(calcul(W, APRES).activeTier.fin, '2027-02-10');
  assert.equal(calcul(W, '2027-02-11T00:00:00Z').activeTier.name, 'Early Bird');
  const r = calcul(R, APRES);
  assert.equal(r.activeTier.id, 'tier_1');
  assert.ok(!('fin' in r.activeTier));
  assert.equal(calcul(P, APRES).activeTier.id, 'pass_r2', 'les autres suivent la date commune');
});

test('sa date marche aussi quand la date commune est coupée', () => {
  poser([commun({ actif: false })], [{ billet: W, palier: 'tier_1', mode: 'date', date: '2027-01-31' }]);
  assert.equal(calcul(W, APRES).activeTier.name, 'Early Bird');
  assert.equal(calcul(R, APRES).activeTier.id, 'tier_1');
});

test('coupée, sans date, date impossible, autre release, billet d’ailleurs : sans effet', () => {
  for (const c of [commun({ actif: false }), commun({ date: null }), commun({ date: '2027-02-31' }), commun({ release: 'Autre' }), commun({ billets: [] })]) {
    poser([c]); assert.equal(calcul(W, APRES).activeTier.id, 'tier_1', JSON.stringify(c));
  }
});

test('nouvelle soirée ajoutée à la destination : elle suit sans réenregistrer', () => {
  poser([commun({ billets: [] })]);
  fr.definirDestinations(new Map([[W, 'portimao']]));
  assert.equal(calcul(W, APRES).activeTier.name, 'Early Bird');
  fr.definirDestinations(new Map([[W, 'paris']]));
  assert.equal(calcul(W, APRES).activeTier.id, 'tier_1');
});

test('jamais complet à cause d’une date : la dernière release en stock reste ouverte, sans date affichée', () => {
  poser(tiers(W).map(t => commun({ release: t.name })));
  const a = calcul(W, APRES);
  assert.equal(a.soldOut, false);
  assert.equal(a.activeTier.id, tiers(W).at(-1).id);
  assert.ok(!('fin' in a.activeTier));
  assert.equal(calcul(W, AVANT).activeTier.fin, '2027-01-31', 'ce jour-là le prix passe vraiment à la dernière');
  /* suivantes sans place : la release datée reste ouverte plutôt que de fermer la soirée */
  poser();
  const zero = new Map(tiers(W).slice(1).map(t => [t.id, { price_cents: null, capacity: 0 }]));
  assert.equal(calcul(W, APRES, { prix: zero }).activeTier.id, 'tier_1');
});

test('un prix terminé ne revient jamais : les suivantes vendues, la soirée est complète', () => {
  poser();
  const vendus = tiers(W).slice(1).flatMap(t => Array.from({ length: t.capacity }, () => ({ ticket_tier_id: t.id })));
  assert.ok(vendus.length);
  const a = calcul(W, APRES, { vendus });
  assert.deepEqual([a.soldOut, a.activeTier, a.tiers[0].termine], [true, null, true]);
  assert.ok(!('fin' in calcul(W, AVANT, { vendus }).activeTier), 'suivantes déjà vendues : on n’annonce pas de suite');
});

test('release renommée après coup : elle garde sa date', () => {
  poser([commun({ release: 'Ancien nom', paliers: [`${W}--tier_1`] })]);
  assert.equal(calcul(W, APRES).activeTier.name, 'Early Bird');
  assert.equal(calcul(R, APRES).activeTier.id, 'tier_1');
});

test('release partie avant sa date : épuisée, pas « terminée »', () => {
  poser();
  const vendus = Array.from({ length: tiers(W)[0].capacity }, () => ({ ticket_tier_id: 'tier_1' }));
  const t = calcul(W, APRES, { vendus }).tiers[0];
  assert.deepEqual([t.soldOut, !!t.termine], [true, false]);
});

test('réponse publique : la date et « terminée », jamais de quantité', async () => {
  const hier = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10), loin = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
  const vrai = globalThis.fetch, cles = { 'site:fin-releases': { communs: [commun({ date: hier, billets: [W] }), commun({ destination: 'x', date: loin, billets: [P] })], propres: [] } };
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'k' });
  globalThis.fetch = async u => new Response(JSON.stringify(lignesReglages(u, cles)));
  try {
    require('../netlify/functions/lib/site-tickets.js').oublierCache();
    utiliserBase(fausseBase({ app_settings: [] }));
    const r = await require('../netlify/functions/ticket-availability.js').handler({ httpMethod: 'GET' });
    const evs = JSON.parse(r.body).events, w = evs.find(e => e.ticketId === W), p = evs.find(e => e.ticketId === P);
    assert.equal(w.tiers[0].termine, true); assert.equal(w.activeTier.name, 'Early Bird');
    assert.equal(p.activeTier.fin, loin); assert.equal(p.activeTier.finAuj, false);
    assert.doesNotMatch(r.body, /"(sold|remaining|capacity|reserved)"/);
  } finally { globalThis.fetch = vrai; require('../netlify/functions/lib/site-tickets.js').oublierCache(); }
});

test('pages du site : après la date, le prix de départ est celui de la release suivante', () => {
  poser();
  const id = W, avant = cat.getTicketDefinition(id);
  assert.equal(fr.billetCourant(id, new Date(AVANT)), avant, 'rien de fermé : le billet du catalogue tel quel');
  const b = fr.billetCourant(id, new Date(APRES));
  assert.equal(b.amount, avant.tiers[1].amount);
  assert.equal(b.tiers.length, avant.tiers.length, 'la release terminée reste dans la liste');
  assert.equal(fr.paliersOuverts(b)[0].name, 'Early Bird');
  assert.equal(fr.paliersOuverts(avant).length, avant.tiers.length);
  assert.equal(fr.prochaineFin(Date.parse(AVANT)), Date.parse(APRES));
  assert.equal(fr.prochaineFin(Date.parse(APRES)), Infinity);
});
