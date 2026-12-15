// Pass d'une destination : une soirée ajoutée au programme de la page (billet créé dans l'admin) entre dans ses pass
// partout — carte du pass, choix des soirées, propositions du panier, validation du paiement et billets émis.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DEFAUTS, INDEX } from '../netlify/functions/lib/site/defauts.gen.mjs';
process.env.MK_SOIREES_OUVERTES = '1';

const require = createRequire(import.meta.url);
const cat = require('../netlify/functions/lib/ticket-catalog.js');
const site = require('../netlify/functions/lib/site-tickets.js');

const billet = (id, nom, o = {}) => ({ id, nom, devise: 'eur', date: '2027-06-09', heure: '10 PM', lieu: 'Portimão', actif: true, paliers: [{ id: 'tier_1', nom: 'GA', prix: 20, capacite: 100 }], ...o });
const NOUVEAU = billet('site_neon_night', 'Neon Night');
const DOLLARS = billet('site_usd_party', 'Dollar Party', { devise: 'usd' });
const ev = (billet_id, nom, type = 'nuit') => ({ id: billet_id.replace(/_/g, '-'), nom, date: '2027-06-09', debut: '22:00', fin: '04:00', type, billet_id });
const PROGRAMME = [...DEFAUTS.portimao.evenements, ev('site_neon_night', 'Neon Night'), ev('site_usd_party', 'Dollar Party')];
const PAGE = { ...DEFAUTS.portimao, evenements: PROGRAMME };
after(() => { site.appliquer([]); cat.setGroupesPass({}); });

test('un pass au choix compte les soirées du programme de sa destination (même devise, pas le bateau ni un pass)', () => {
  site.appliquer([NOUVEAU, DOLLARS]);
  const s = cat.choixDuPass('pt27_pass_3', PROGRAMME).soirees;
  assert.ok(s.includes('site_neon_night'));
  assert.ok(s.includes('pt27_welcome_party'));
  assert.ok(!s.includes('site_usd_party'), 'autre devise');
  assert.ok(!cat.choixDuPass('pt27_pass_3', [...PROGRAMME, ev('pt27_pass_5', 'x'), ev('site_neon_night', 'Neon', 'bateau')]).soirees.includes('pt27_pass_5'));
  assert.ok(!cat.choixDuPass('pt27_pass_3').soirees.includes('site_neon_night'), 'sans programme : catalogue seul');
});

test('le pass « toutes les soirées » s’étend aussi, un pass à soirées fixes jamais', () => {
  site.appliquer([NOUVEAU]);
  cat.setGroupesPass({ pt27_pass_all: PROGRAMME, flex_trio_pass: PROGRAMME });
  assert.ok(cat.getPackageEventDefinitions('pt27_pass_all').some(d => d.id === 'site_neon_night'));
  assert.ok(!(cat.getPackageEventDefinitions('flex_trio_pass') || []).some(d => d.id === 'site_neon_night'));
  cat.setGroupesPass({});
});

test('les billets du site chargent aussi le programme des destinations (paiement et webhook)', async () => {
  site.oublierCache();
  const vals = { 'site:billets': [NOUVEAU], 'site:index': INDEX, 'site:page:en:portimao': PAGE };
  const f = async u => {
    const url = decodeURIComponent(String(u));
    const lignes = Object.entries(vals).filter(([k]) => url.includes(`key=eq.${k}`) || (url.includes('key=in.') && url.includes(`"${k}"`)))
      .map(([key, v]) => ({ key, value: JSON.stringify(v) }));
    return new Response(JSON.stringify(lignes), { status: 200 });
  };
  assert.equal(await site.chargerBilletsSite({ env: { SUPABASE_URL: 'https://b.test', SUPABASE_SERVICE_ROLE_KEY: 'k' }, f, maintenant: 5e9 }), true);
  assert.ok(cat.choixDuPass('pt27_pass_5').soirees.includes('site_neon_night'));
  site.oublierCache(); cat.setGroupesPass({});
});

test('la page destination : carte du pass et choix des soirées incluent la nouvelle soirée', async () => {
  const { default: page } = await import('../netlify/functions/page.mjs');
  site.appliquer([NOUVEAU]);
  /* Portimão est « annoncé » dans le dépôt (achat fermé, pas de feuille de choix) : servi en vente, comme dans aide.mjs */
  const lire = async k => (k === 'site:page:en:portimao' ? JSON.stringify({ ...PAGE, statut: 'en_vente', ouverture: '' }) : null);
  const html = await (await page(new Request('https://makenaevents.com/afronation'), {}, lire)).text();
  const carte = html.match(/data-pass="pt27_pass_3"[^>]*data-soirees="([^"]*)"/);
  assert.ok(carte && carte[1].split(' ').includes('site_neon_night'), 'data-soirees');
  assert.match(html, /class="pk-o" data-e="site_neon_night"/);
});
