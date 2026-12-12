// Deux soirées qui portent le même nom (2026 et 2027, ou les deux brunchs) ne partagent jamais leur stock,
// ni leurs acheteurs dans les outils de l'admin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase } from './aide-fonctions.mjs';
const require = createRequire(import.meta.url);
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');
const dispo = require('../netlify/functions/lib/tier-availability.js');

const vendu = (n, o) => Array.from({ length: n }, () => ({ status: 'valid', ticket_tier_id: 'tier_1', ...o }));

test('les ventes 2026 d’une soirée ne consomment pas le stock de la soirée 2027 du même nom', async () => {
  const d26 = catalogue.getTicketDefinition('welcome_party'), d27 = catalogue.getTicketDefinition('pt27_welcome_party');
  assert.equal(d26.name, d27.name, 'cas réel : même nom');
  const base = fausseBase({
    event_tickets: [
      ...vendu(15, { event_name: d26.name, ticket_id: 'welcome_party', event_date: d26.date }),
      ...vendu(4, { event_name: d26.name, ticket_id: null, event_date: d26.date }), // anciens billets sans identifiant : reconnus à leur date
      ...vendu(3, { event_name: d27.name, ticket_id: 'pt27_welcome_party', event_date: d27.date }),
    ],
    event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [],
  });
  const a = await dispo.getAvailabilityForTicket(base, 'pt27_welcome_party');
  const p1 = a.tiers.find(t => t.id === 'tier_1');
  assert.equal(p1.sold, 3);
});

test('les deux brunchs (6 et 13 juin) ont chacun leur stock', async () => {
  const base = fausseBase({
    event_tickets: vendu(7, { event_name: 'Brunch & Day Party', ticket_id: 'pt27_brunch_day_party_june_6' }),
    event_ticket_reservations: [], ticket_config_overrides: [], app_settings: [],
  });
  const a = await dispo.getAvailabilityForTicket(base, 'pt27_brunch_day_party_june_13');
  assert.equal(a.tiers.find(t => t.id === 'tier_1').sold, 0);
  const b = await dispo.getAvailabilityForTicket(base, 'pt27_brunch_day_party_june_6');
  assert.equal(b.tiers.find(t => t.id === 'tier_1').sold, 7);
});

test('memeSoiree : identifiant d’abord, sinon la date, sinon (nom unique) le nom', () => {
  const { memeSoiree } = catalogue;
  assert.equal(memeSoiree({ ticket_id: 'welcome_party' }, 'pt27_welcome_party'), false);
  assert.equal(memeSoiree({ ticket_id: null, event_date: catalogue.getTicketDefinition('pt27_welcome_party').date }, 'pt27_welcome_party'), true);
  assert.equal(memeSoiree({ ticket_id: null, event_date: 'June 30, 2026' }, 'pt27_welcome_party'), false);
  assert.equal(memeSoiree({ ticket_id: null, event_date: null }, 'dc_welcome_party'), true, 'nom unique : comportement inchangé');
});
