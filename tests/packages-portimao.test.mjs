// Packages Portimão 2027 : trois pass (3 au choix, 5 au choix, tout compris), releases de la grille tarifaire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');

const SOIREES = catalogue.listTicketDefinitions().map(t => t.id).filter(id => id.startsWith('pt27_') && !id.startsWith('pt27_pass_'));
const GRILLE = {
  pt27_pass_3: [[3900, 10], [4900, 15], [6500, 25], [7900, 50], [9900, 60], [12900, 40]],
  pt27_pass_5: [[5900, 10], [7900, 15], [9900, 25], [11900, 50], [15900, 60], [19900, 40]],
  pt27_pass_all: [[14900, 5], [19900, 10], [24900, 15], [29900, 20], [34900, 25], [39900, 25]],
};
const RELEASES = ['Community Release', 'Early Bird', 'First Release', 'Second Release', 'Third Release', 'Final Release'];

test('les 13 soirées 2027 existent (base des pass)', () => assert.equal(SOIREES.length, 13));

for (const [id, g] of Object.entries(GRILLE)) test(`${id} : releases, prix et quantités de la grille, en euros`, () => {
  const t = catalogue.getTicketDefinition(id);
  assert.ok(t, id);
  assert.equal(t.currency, 'eur');
  const p = catalogue.getTicketTiers(t);
  assert.deepEqual(p.map(x => x.name), RELEASES);
  assert.deepEqual(p.map(x => [x.amount, x.capacity]), g);
  /* identifiants propres aux pass : une vente de pass ne consomme jamais les places d'une soirée seule */
  assert.ok(p.every(x => /^pass_r\d$/.test(x.id)));
});

test('pass 3 et 5 : au choix parmi les soirées de jour et de nuit (jamais le bateau)', () => {
  assert.deepEqual(catalogue.choixDuPass('pt27_pass_3'), { nombre: 3, soirees: SOIREES });
  assert.deepEqual(catalogue.choixDuPass('pt27_pass_5'), { nombre: 5, soirees: SOIREES });
  assert.equal(catalogue.isPackageTicket('pt27_pass_3'), false, 'pas de liste fixe : les soirées viennent du choix');
});

test('pass tout compris : toutes les soirées incluses, un billet par soirée', () => {
  assert.equal(catalogue.choixDuPass('pt27_pass_all'), null);
  assert.deepEqual(catalogue.getTicketDefinition('pt27_pass_all').includedEventIds, SOIREES);
  assert.equal(catalogue.isPackageTicket('pt27_pass_all'), true);
});

import { fausseBase } from './aide-fonctions.mjs';
const dispo = require('../netlify/functions/lib/tier-availability.js');

test('ventes de pass comptées sur leurs réservations payées, jamais sur les billets des soirées', async () => {
  const base = fausseBase({
    /* billets émis par des pass : nom et palier de soirée, ne doivent compter ni pour le pass ni pour la soirée */
    event_tickets: Array.from({ length: 9 }, () => ({ event_name: 'Welcome Party', status: 'valid', ticket_tier_id: 'pass_r1' })),
    event_ticket_reservations: [
      { ticket_id: 'pt27_pass_3', tier_id: 'pass_r1', quantity: 6, status: 'paid', expires_at: '2000-01-01T00:00:00Z' },
      { ticket_id: 'pt27_pass_3', tier_id: 'pass_r1', quantity: 3, status: 'pending', expires_at: '2999-01-01T00:00:00Z' },
      { ticket_id: 'pt27_pass_5', tier_id: 'pass_r1', quantity: 10, status: 'paid', expires_at: '2000-01-01T00:00:00Z' },
    ],
    ticket_config_overrides: [], app_settings: [],
  });
  const p3 = await dispo.getAvailabilityForTicket(base, 'pt27_pass_3');
  assert.equal(p3.activeTier.id, 'pass_r1');
  assert.equal(p3.activeTier.remaining, 1, '10 - 6 payées - 3 en cours');
  const p5 = await dispo.getAvailabilityForTicket(base, 'pt27_pass_5');
  assert.equal(p5.activeTier.name, 'Early Bird', 'Community Release épuisée : release suivante');
  const soiree = await dispo.getAvailabilityForTicket(base, 'pt27_welcome_party');
  assert.equal(soiree.activeTier.remaining, 20, 'les billets issus des pass ne prennent aucune place de Community Release');
});
