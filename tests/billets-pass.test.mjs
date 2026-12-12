// Pass créés dans l'admin (Billets) : un billet du site peut inclure plusieurs soirées (billets du code ou du site).
// Il devient alors un pass partout : e-mail, check-in, commandes par soirée (includedEventIds).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { traiter } from '../netlify/functions/lib/site/admin.mjs';
import { baseMemoire, createAdminToken } from './aide-admin.mjs';

const require = createRequire(import.meta.url);
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');
const billets = require('../netlify/functions/lib/site-tickets.js');

const SOIREE = { id: 'site_dc_rooftop', nom: 'Rooftop Night · D.C.', date: '2099-09-05', actif: true, paliers: [{ id: 'tier_1', nom: 'Regular', prix: 30 }] };
const PASS = { id: 'site_dc_weekend_pass', nom: 'D.C. Weekend Pass', date: '2099-09-04', actif: true, paliers: [{ id: 'tier_1', nom: 'Pass', prix: 70 }],
  inclut: [{ billet: 'dc_welcome_party' }, { billet: 'site_dc_rooftop' }] };

test('un billet avec au moins deux soirées incluses devient un pass', () => {
  billets.appliquer([SOIREE, PASS]);
  assert.deepEqual(catalogue.getTicketDefinition('site_dc_weekend_pass').includedEventIds, ['dc_welcome_party', 'site_dc_rooftop']);
  assert.equal(catalogue.isPackageTicket('site_dc_weekend_pass'), true);
  assert.deepEqual(catalogue.getPackageEventDefinitions('site_dc_weekend_pass').map(e => e.id), ['dc_welcome_party', 'site_dc_rooftop']);
  assert.equal(catalogue.isPackageTicket('site_dc_rooftop'), false);
  billets.appliquer([]);
});

test('pass invalide : une seule soirée, doublon ou lui-même → refusé', () => {
  assert.equal(billets.versCatalogue({ ...PASS, inclut: [{ billet: 'dc_welcome_party' }] }), null);
  assert.equal(billets.versCatalogue({ ...PASS, inclut: [{ billet: 'dc_welcome_party' }, { billet: 'dc_welcome_party' }] }), null);
  assert.equal(billets.versCatalogue({ ...PASS, inclut: [{ billet: 'dc_welcome_party' }, { billet: PASS.id }] }), null);
  assert.equal(billets.versCatalogue({ ...PASS, inclut: [] }).includedEventIds, undefined);
});

const appel = (base, corps) => traiter(new Request('https://x/a', {
  method: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify(corps),
}), { base, purger: async () => true });

test('admin : une soirée incluse inconnue ou elle-même un pass est refusée sur le champ', async () => {
  const inconnue = await appel(baseMemoire(), { action: 'billets', contenu: { billets: [SOIREE, { ...PASS, inclut: [{ billet: 'dc_welcome_party' }, { billet: 'site_inconnu' }] }] }, version: null });
  assert.equal(inconnue.status, 400);
  assert.ok((await inconnue.json()).erreurs.some(e => e.champ === 'billets[1].inclut'));
  const passDansPass = await appel(baseMemoire(), { action: 'billets', contenu: { billets: [SOIREE, { ...PASS, inclut: [{ billet: 'dc_welcome_party' }, { billet: 'dc_trio_pass' }] }] }, version: null });
  assert.equal(passDansPass.status, 400);
});

test('admin : un pass valide est enregistré avec ses soirées', async () => {
  const b = baseMemoire();
  const r = await appel(b, { action: 'billets', contenu: { billets: [SOIREE, PASS] }, version: null });
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  assert.deepEqual(JSON.parse(b.m.get('site:billets').value)[1].inclut, PASS.inclut);
});
