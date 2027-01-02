// Tableau des soirées (admin) : plus de 1000 billets comptés (lecture par pages, plafond de Supabase) ;
// une panne de la table des imports Eventbrite est journalisée sans bloquer le tableau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { listTicketDefinitions } = require('../netlify/functions/lib/ticket-catalog.js');

test('1500 billets d’une soirée : tous comptés ; Eventbrite en panne : journalisé, tableau servi', async () => {
  const nom = listTicketDefinitions().find(t => t.id === 'dc_all_white_boat_party').name;
  const billets = Array.from({ length: 1500 }, (_, i) => ({ id: 't' + i, ticket_code: 'C' + i, event_name: nom, status: 'valid', checked_in: false, created_at: '2026-01-01T00:00:00Z' }));
  /* remboursé ou annulé : plus attendu à la porte ; remboursé après être entré : il reste compté des deux côtés */
  billets.push({ ...billets[0], id: 'r1', ticket_code: 'R1', status: 'refunded' }, { ...billets[0], id: 'r2', ticket_code: 'R2', status: 'cancelled' }, { ...billets[0], id: 'r3', ticket_code: 'R3', status: 'refunded', checked_in: true });
  process.env.SUPABASE_URL = 'https://base.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle';
  utiliserBase(fausseBase({ event_tickets: billets }, { plafond: 1000, erreurs: { 'eventbrite_imports:select': { message: 'panne' } } }));
  const vrai = globalThis.fetch, err = console.error, erreurs = [];
  globalThis.fetch = async () => new Response('[]');
  console.error = (...a) => erreurs.push(a.map(x => (x && x.message) || String(x)).join(' '));
  let r;
  try {
    const { handler } = require('../netlify/functions/admin-events.js');
    r = await handler({ httpMethod: 'GET', headers: { authorization: 'Bearer ' + createAdminToken('lea') } });
  } finally { globalThis.fetch = vrai; console.error = err; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; }
  assert.equal(r.statusCode, 200, r.body);
  const ev = JSON.parse(r.body).events.find(e => e.id === 'dc_all_white_boat_party');
  assert.equal(ev.totalTickets, 1501); assert.equal(ev.checkedInTickets, 1);
  assert.ok(erreurs.some(e => /eventbrite/i.test(e) && /panne/.test(e)), erreurs.join('\n'));
});
