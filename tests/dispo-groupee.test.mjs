// La disponibilité de tout le catalogue se lit en quelques requêtes groupées (et non 2 à 3 par billet),
// avec exactement les mêmes chiffres que la lecture billet par billet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase } from './aide-fonctions.mjs';
const require = createRequire(import.meta.url);
const catalogue = require('../netlify/functions/lib/ticket-catalog.js');
const dispo = require('../netlify/functions/lib/tier-availability.js');

const futur = new Date(Date.now() + 3600e3).toISOString();
const vendu = (n, o) => Array.from({ length: n }, () => ({ status: 'valid', ticket_tier_id: 'tier_1', ...o }));
const d27 = catalogue.getTicketDefinition('pt27_welcome_party');
const d26 = catalogue.getTicketDefinition('welcome_party');
const pass = catalogue.listTicketDefinitions().find(t => t.compteParReservations && /^pt27_/.test(t.id));

const donnees = () => ({
  event_tickets: [
    ...vendu(15, { event_name: d26.name, ticket_id: 'welcome_party', event_date: d26.date }),
    ...vendu(3, { event_name: d27.name, ticket_id: 'pt27_welcome_party', event_date: d27.date }),
    ...vendu(2, { event_name: d27.name, ticket_id: null, event_date: d27.date }),
    ...vendu(5, { event_name: 'Brunch & Day Party', ticket_id: 'pt27_brunch_day_party_june_6' }),
    ...vendu(1, { event_name: d27.name, ticket_id: 'pt27_welcome_party', status: 'cancelled' }),
  ],
  event_ticket_reservations: [
    { ticket_id: 'pt27_welcome_party', tier_id: 'tier_1', quantity: 2, status: 'pending', expires_at: futur },
    { ticket_id: 'pt27_welcome_party', tier_id: 'tier_1', quantity: 9, status: 'pending', expires_at: '2000-01-01T00:00:00Z' },
    ...(pass ? [{ ticket_id: pass.id, tier_id: catalogue.getTicketTiers(pass)[0].id, quantity: 4, status: 'paid', expires_at: futur }] : []),
  ],
  ticket_config_overrides: [{ ticket_id: 'pt27_welcome_party', tier_id: 'tier_1', price_cents: 1234, capacity: 50 }],
  app_settings: [],
});

test('listAvailability : quelques requêtes groupées pour tout le catalogue', async () => {
  const base = fausseBase(donnees());
  await dispo.listAvailability(base);
  assert.ok(base.journal.length <= 6, `requêtes : ${base.journal.length}`);
});

test('listAvailability donne les mêmes chiffres que la lecture billet par billet', async () => {
  const liste = await dispo.listAvailability(fausseBase(donnees()));
  for (const a of liste.filter(Boolean)) {
    const seul = await dispo.getAvailabilityForTicket(fausseBase(donnees()), a.ticketId);
    assert.deepEqual(a, seul, a.ticketId);
  }
  const w = liste.find(a => a && a.ticketId === 'pt27_welcome_party').tiers.find(t => t.id === 'tier_1');
  assert.deepEqual([w.sold, w.reserved, w.capacity, w.amount], [5, 2, 50, 1234]);
});

test('listAvailability compte au-delà de 1000 billets vendus (lecture par pages)', async () => {
  const d = donnees();
  d.event_tickets.push(...vendu(2500, { event_name: d27.name, ticket_id: 'pt27_welcome_party', event_date: d27.date }));
  const w = (await dispo.listAvailability(fausseBase(d))).find(a => a && a.ticketId === 'pt27_welcome_party').tiers.find(t => t.id === 'tier_1');
  assert.equal(w.sold, 2505);
});

test('ticket-availability : réponse mise en cache 15 s au CDN, jamais par le navigateur', async () => {
  const { utiliserBase } = await import('./aide-fonctions.mjs');
  process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://x.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'k';
  utiliserBase(fausseBase(donnees()));
  const { handler } = require('../netlify/functions/ticket-availability.js');
  const r = await handler({ httpMethod: 'GET' });
  assert.equal(r.statusCode, 200);
  assert.match(r.headers['Netlify-CDN-Cache-Control'] || '', /s-maxage=15/);
  assert.match(r.headers['Cache-Control'], /max-age=0/);
  const e = await handler({ httpMethod: 'POST' });
  assert.doesNotMatch(JSON.stringify(e.headers), /s-maxage/);
});
