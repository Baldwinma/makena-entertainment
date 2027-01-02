// Ce que la page propose, le paiement l'accepte : soirée créée dans l'Admin, adresse changée, lieu, horaires, places.
import './horloge.mjs';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, lignesReglages } from './aide-fonctions.mjs';

Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'k' });
const require = createRequire(import.meta.url), F = '../netlify/functions/';
const { DEFAUTS, INDEX } = await import(F + 'lib/site/defauts.gen.mjs');
const { default: page } = await import(F + 'page.mjs');
const contenu = await import(F + 'lib/site/contenu.mjs');
const cat = require(F + 'lib/ticket-catalog.js'), fins = require(F + 'lib/fin-releases.js'), site = require(F + 'lib/site-tickets.js'), promo = require(F + 'lib/codes-promo.js');
const dispo = require(F + 'lib/tier-availability.js'), lieux = require(F + 'lib/contenu-soiree.js'), { fuseauDuLieu } = require(F + 'lib/fuseau.js');

const BILLET = { id: 'site_neuve', nom: 'Brand New Party', devise: 'eur', date: '2027-06-09', heure: '10 PM - 4 AM', lieu: 'Portimao', actif: true, paliers: [{ id: 'tier_1', nom: 'Early', prix: 25, capacite: 100 }] };
let reg;
const lire = async k => (reg[k] === undefined ? null : JSON.stringify(reg[k]));
beforeEach(() => {
  const port = structuredClone(DEFAUTS.portimao); port.statut = 'en_vente'; delete port.ouverture;
  const neuve = { ...structuredClone(DEFAUTS['portimao-2027-all-white-day']), billet_id: 'site_neuve', nom: 'Brand New Party', landing: true, statut: 'annonce', date: '2027-06-09', festival: { nom: 'P', lien: '/portimao' } }; delete neuve.ouverture;
  reg = { 'site:index': [...INDEX, { id: 'neuve', modele: 'evenement', chemin: '/events/neuve', statut: 'publie', titre: 'x' }], 'site:page:en:portimao': port, 'site:page:en:neuve': neuve, 'site:billets': [BILLET] };
  site.oublierCache(); fins.definirPrix([]);
});
globalThis.fetch = async u => new Response(JSON.stringify(lignesReglages(u, reg)));
const aller = chemin => page(new Request('https://m.test' + chemin), {}, lire);
const reglages = () => fausseBase({ app_settings: Object.entries(reg).map(([key, v]) => ({ key, value: JSON.stringify(v) })) });

test('soirée créée sous sa destination : le paiement, les pass, la date commune et les codes promo la connaissent', async () => {
  await site.chargerBilletsSite();
  assert.equal(cat.venteFermee('site_neuve'), false);
  for (const p of ['pt27_pass_3', 'pt27_pass_5']) assert.ok(cat.choixDuPass(p).soirees.includes('site_neuve'), p);
  assert.ok(cat.soireesIncluses('pt27_pass_all').includes('site_neuve'));
  fins.definir({ propres: [], communs: [{ actif: true, destination: 'portimao', release: 'Early', date: '2027-02-01', billets: [], paliers: [] }] });
  assert.equal(fins.finDe('site_neuve', { id: 'tier_1', name: 'Early' }), '2027-02-01'); fins.definir(null);
  assert.equal((await promo.destinationsDesBillets(reglages())).site_neuve, 'portimao');
  /* destination pas encore en vente : fermée, sauf si la page de la soirée vend elle-même */
  reg['site:page:en:portimao'].statut = 'annonce'; site.oublierCache(); await site.chargerBilletsSite();
  assert.equal(cat.venteFermee('site_neuve'), true); assert.equal(cat.venteFermee('pt27_welcome_party'), true);
  reg['site:page:en:neuve'].statut = 'en_vente'; site.oublierCache(); await site.chargerBilletsSite();
  assert.equal(cat.venteFermee('site_neuve'), false); assert.equal(cat.venteFermee('pt27_welcome_party'), true);
});

test('soirée encore fermée dans la Billetterie : hors des pass, le VIP se vend toujours ; un billet « autre » du programme suit la destination', async () => {
  reg['site:billets'] = [{ ...BILLET, actif: false }]; await site.chargerBilletsSite();
  assert.equal(cat.soireesIncluses('pt27_pass_all').includes('site_neuve'), false); assert.equal(cat.choixDuPass('pt27_pass_3').soirees.includes('site_neuve'), false);
  const p = reg['site:page:en:portimao']; p.statut = 'annonce'; p.evenements[0].autres_billets = [{ billet_id: 'site_neuve' }]; reg['site:page:en:neuve'].statut = 'en_vente';
  site.oublierCache(); await site.chargerBilletsSite(); assert.equal(cat.venteFermee('site_neuve'), true);
});

test('destination jamais republiée : ses codes promo valent, la soirée neuve est rangée avec elle, le reste ne change pas', async () => {
  delete reg['site:page:en:portimao']; await site.chargerBilletsSite();
  const d = await promo.destinationsDesBillets(reglages());
  assert.deepEqual([d.site_neuve, d.pt27_welcome_party, d.pt27_pass_3], ['portimao', 'portimao', 'portimao']);
  assert.ok(cat.choixDuPass('pt27_pass_3').soirees.includes('site_neuve')); assert.equal(cat.venteFermee('pt27_welcome_party'), false);
});

test('adresse changée : les paramètres suivent, avant l’ancre ; la soirée retrouve sa destination', async () => {
  reg['site:index'] = reg['site:index'].map(p => (p.id === 'portimao' ? { ...p, chemin: '/portimao-festival', anciens: ['/portimao'] } : p));
  const r = await aller('/portimao?i=abcd&utm_source=ig');
  assert.deepEqual([r.status, r.headers.get('location'), r.headers.get('netlify-vary')], [301, '/portimao-festival?i=abcd&utm_source=ig', 'query']);
  const l = await aller('/events/neuve'), h = await l.text();
  assert.equal(l.status, 200); assert.match(h, /data-ticket-id="site_neuve"/);
  const o = await contenu.chargerOffres(lire); assert.equal(o.soirees.find(s => s.id === 'site_neuve')?.groupe ?? '/portimao-festival', '/portimao-festival');
  reg['site:page:en:neuve'].landing = false;
  const f = await aller('/events/neuve?ref=LEA'); assert.equal(f.status, 302); assert.match(f.headers.get('location'), /^\/portimao\?ref=LEA#soiree-/);
  reg['site:page:en:neuve'].statut = 'en_vente';
  const v = await contenu.pagesEnVente(lire, new Set([reg['site:page:en:neuve'].slug]), '2027-01-02');
  assert.equal([...v.values()].find(x => x.genre === 'evenement')?.parent, '/portimao-festival');
});

test('lien parent avec paramètres ou vers un autre site', async () => {
  const n = reg['site:page:en:neuve']; n.landing = false; n.festival.lien = '/portimao?a=1';
  assert.match((await aller('/events/neuve?ref=LEA')).headers.get('location'), /^\/portimao\?a=1&ref=LEA#/);
  n.festival.lien = 'https://autre.test/x'; assert.doesNotMatch((await aller('/events/neuve?ref=LEA')).headers.get('location'), /LEA/);
  const i = [{ id: 'p', chemin: '/neuf', statut: 'publie', anciens: ['/portimao'] }];
  assert.deepEqual(['https://makenaevents.com/portimao', '/portimao#x', 'https://autre.test/x'].map(l => contenu.adresseActuelle(l, i)), ['/neuf', '/neuf', 'https://autre.test/x']);
});

test('horaires saisis librement : fin le lendemain matin à l’heure du lieu ; Admin et site ont les mêmes fuseaux', async () => {
  const fin = (h, l = 'Portimao') => dispo.getEventEndDatetime('June 9, 2027', h, l).toISOString();
  for (const h of ['10 PM - 4 AM', '10pm-4am', '22:00 - 04:00', '22h – 4h', '10 PM to 4 AM']) assert.equal(fin(h), '2027-06-10T03:00:00.000Z', h);
  for (const h of ['Doors 10 PM – 4 AM', '10-4 AM']) assert.equal(fin(h), '2027-06-10T03:00:00.000Z', h);
  assert.equal(fin('3-8 PM'), '2027-06-09T19:00:00.000Z');
  assert.equal(fin('2 PM - 8 PM'), '2027-06-09T19:00:00.000Z'); assert.equal(fin('10 PM - late'), '2027-06-09T22:59:00.000Z');
  const { jourAuLieu } = await import('../assets/admin/billets-fin.js'), d = new Date('2027-07-01T23:30:00Z');
  for (const [l, tz] of [['Albufeira', 'Europe/Lisbon'], ['Paris', 'Europe/Paris'], ['London, UK', 'Europe/London'], ['Ibiza', 'Europe/Madrid'], ['Beltsville, MD', 'America/New_York'], ['', 'America/New_York']]) {
    assert.equal(fuseauDuLieu(l), tz, l); assert.equal(jourAuLieu(l, d), new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d), l);
  }
});

test('release rouverte dans la Billetterie : les ventes sont lues pour toutes les soirées ; release fermée à la main : prix de la suivante', async () => {
  site.appliquer([{ ...BILLET, paliers: [{ id: 'tier_1', nom: 'Early', prix: 25, capacite: 0 }] }]);
  const base = fausseBase({ ticket_config_overrides: [{ ticket_id: 'site_neuve', tier_id: 'tier_1', price_cents: 2500, capacity: 10 }],
    event_tickets: Array.from({ length: 10 }, (_, i) => ({ id: i, ticket_id: 'site_neuve', event_name: 'Brand New Party', event_date: 'June 9, 2027', ticket_tier_id: 'tier_1', status: 'valid' })), event_ticket_reservations: [] });
  assert.equal((await dispo.listAvailability(base)).find(a => a.ticketId === 'site_neuve').soldOut, true);
  site.appliquer([{ ...BILLET, paliers: [{ id: 'tier_1', nom: 'Early', prix: 25, capacite: 0 }, { id: 'tier_2', nom: 'GA', prix: 40, capacite: 10 }] }]);
  assert.equal(fins.billetCourant('site_neuve').amount, 4000);
});

test('lieu choisi dans l’Admin : sur tous les billets ; lecture impossible : le lieu d’origine', async () => {
  const b = [{ ticket_id: 'pt27_welcome_party', event_location: 'Portimao, Portugal' }, { ticket_id: 'x', event_location: 'Y' }];
  const ok = fausseBase({ event_content_overrides: [{ ticket_id: 'pt27_welcome_party', location: 'NoSoloÁgua' }] });
  assert.deepEqual((await lieux.avecLieux(ok, b)).map(x => x.event_location), ['NoSoloÁgua', 'Y']);
  assert.deepEqual((await lieux.avecLieux({ from() { throw new Error('panne'); } }, b)).map(x => x.event_location), ['Portimao, Portugal', 'Y']);
});
