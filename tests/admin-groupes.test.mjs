// Admin Ventes → Groupes : chaque paiement groupé avec ses personnes (prénom, e-mail) et le statut de chaque part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';

const require = createRequire(import.meta.url);
process.env.ADMIN_SESSION_SECRET = 'secret-de-test';
process.env.SUPABASE_URL = 'https://x.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'cle-de-test';
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const { handler } = require('../netlify/functions/admin-groupes.js');

const appel = h => handler({ httpMethod: 'GET', headers: h || { authorization: 'Bearer ' + createAdminToken('lea') } });
const futur = new Date(Date.now() + 20 * 3600e3).toISOString(), passe = new Date(Date.now() - 3600e3).toISOString();
const groupe = (id, cree, expire, noms) => ({ key: `site:groupe:${id}`, value: JSON.stringify({ id, ticketId: 'pt27_welcome_party', tierName: 'Release 1', montant: 4500, devise: 'eur', nomSoiree: 'Welcome Party', cree, expire, rappel: false, clos: false,
  parts: noms.map(n => ({ nom: n, email: `${n.toLowerCase()}@x.co`, t: 'j'.repeat(20) + n })) }) });
const resa = (id, k, status, expires_at) => ({ stripe_session_id: `grp_${id}_${k}`, status, expires_at, quantity: 1 });

test('liste les groupes, plus récents d’abord, avec e-mails et statut de chaque part ; ignore les sessions de paiement', async () => {
  utiliserBase(fausseBase({
    app_settings: [
      groupe('aaaaaaaaaaaa', '2026-12-01T10:00:00Z', futur, ['Lio', 'Ana', 'Bob']),
      groupe('bbbbbbbbbbbb', '2026-12-05T10:00:00Z', passe, ['Zoe', 'Max']),
      { key: 'site:groupe-session:aaaaaaaaaaaa_1', value: '"cs_x"' },
    ],
    event_ticket_reservations: [
      resa('aaaaaaaaaaaa', 0, 'pending', futur), resa('aaaaaaaaaaaa', 1, 'paid', futur), resa('aaaaaaaaaaaa', 2, 'pending', futur),
      resa('bbbbbbbbbbbb', 0, 'paid', passe), resa('bbbbbbbbbbbb', 1, 'pending', passe),
    ],
  }));
  const r = await appel();
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['Cache-Control'], 'no-store');
  const { groupes } = JSON.parse(r.body);
  assert.deepEqual(groupes.map(g => g.id), ['bbbbbbbbbbbb', 'aaaaaaaaaaaa']);
  const a = groupes[1];
  assert.equal(a.nomSoiree, 'Welcome Party');
  assert.equal(a.payees, 1);
  assert.deepEqual(a.parts, [{ nom: 'Lio', email: 'lio@x.co', statut: 'attente' }, { nom: 'Ana', email: 'ana@x.co', statut: 'paye' }, { nom: 'Bob', email: 'bob@x.co', statut: 'attente' }]);
  assert.deepEqual(groupes[0].parts.map(p => p.statut), ['paye', 'libere']);
  assert.ok(!r.body.includes('jjjjjjjjjj'), 'aucun jeton de lien renvoyé');
});

test('sans jeton : 401 ; autre méthode : 405', async () => {
  assert.equal((await appel({})).statusCode, 401);
  assert.equal((await handler({ httpMethod: 'POST', headers: {} })).statusCode, 405);
});
