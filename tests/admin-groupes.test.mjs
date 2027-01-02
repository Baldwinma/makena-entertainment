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
  assert.equal((await handler({ httpMethod: 'PUT', headers: {} })).statusCode, 405);
});

test('POST annuler : places non payées remises en vente, parts payées gardées, groupe marqué annulé', async () => {
  const base = fausseBase({
    app_settings: [groupe('cccccccccccc', '2026-12-06T10:00:00Z', futur, ['Lio', 'Ana', 'Bob'])],
    event_ticket_reservations: [resa('cccccccccccc', 0, 'pending', futur), resa('cccccccccccc', 1, 'paid', futur), resa('cccccccccccc', 2, 'pending', futur)],
  }, { reel: true });
  utiliserBase(base);
  const annuler = require('../netlify/functions/groupe-annuler.js');
  const envois = []; const avant = annuler.envoyer; annuler.envoyer = async m => envois.push(m);
  try {
    const poste = (corps, h) => handler({ httpMethod: 'POST', headers: h || { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify(corps) });
    assert.equal((await poste({ id: 'cccccccccccc' }, {})).statusCode, 401);
    assert.equal((await poste({ id: 'dddddddddddd' })).statusCode, 404);
    const r = await poste({ id: 'cccccccccccc' });
    assert.equal(r.statusCode, 200);
    const resas = base.tables.event_ticket_reservations;
    assert.ok(new Date(resas[0].expires_at) <= new Date() && new Date(resas[2].expires_at) <= new Date());
    assert.equal(resas[1].status, 'paid');
    const g = JSON.parse(base.tables.app_settings[0].value);
    assert.ok(g.clos && g.annule);
    assert.deepEqual(envois.map(m => m.to).sort(), ['bob@x.co']);
    assert.equal((await poste({ id: 'cccccccccccc' })).statusCode, 409);
    const liste = JSON.parse((await appel()).body).groupes;
    assert.ok(liste[0].annule);
  } finally { annuler.envoyer = avant; }
});

const poster = corps => handler({ httpMethod: 'POST', headers: { authorization: 'Bearer ' + createAdminToken('lea') }, body: JSON.stringify(corps) });
const fonction = require('../netlify/functions/admin-groupes.js');
async function avecEnvois(faire, refus = () => false) {
  const envois = [], avant = fonction.envoyer;
  fonction.envoyer = async m => { if (refus(m)) throw new Error('refusé'); envois.push(m); };
  try { await faire(envois); } finally { fonction.envoyer = avant; }
}
const ouvert = (expire = futur, cree = new Date().toISOString()) => {
  const b = fausseBase({ app_settings: [groupe('eeeeeeeeeeee', cree, expire, ['Lio', 'Ana', 'Bob'])],
    event_ticket_reservations: [resa('eeeeeeeeeeee', 0, 'paid', expire), resa('eeeeeeeeeeee', 1, 'pending', expire), resa('eeeeeeeeeeee', 2, 'pending', expire)] }, { reel: true });
  utiliserBase(b); return b;
};
const ligne = b => JSON.parse(b.tables.app_settings[0].value);

test('POST relancer : chaque ami reçoit SON lien, jamais celui qui a payé, pas deux fois en 10 minutes', () => avecEnvois(async envois => {
  const b = ouvert(), id = 'eeeeeeeeeeee';
  assert.equal((await poster({ id, action: 'relancer', k: 1 })).statusCode, 200);
  assert.deepEqual(envois.map(m => m.to), ['ana@x.co']); assert.match(envois[0].html, new RegExp(`g=${id}&amp;t=${'j'.repeat(20)}Ana"`));
  assert.ok(ligne(b).relances['1']);
  assert.equal((await poster({ id, action: 'relancer', k: 1 })).statusCode, 429);
  assert.equal((await poster({ id, action: 'relancer', k: 0 })).statusCode, 409, 'déjà payé');
  assert.equal(JSON.parse((await poster({ id, action: 'relancer' })).body).envoyes, 1, 'seulement celui pas relancé');
  assert.deepEqual(envois.map(m => m.to), ['ana@x.co', 'bob@x.co']);
  const vu = JSON.parse((await appel()).body).groupes[0]; assert.ok(vu.parts[1].relance); assert.ok(!vu.parts[0].relance);
  assert.equal((await poster({ id, action: 'autre' })).statusCode, 400); assert.ok(!ligne(b).annule, 'une action inconnue n’annule rien');
}));

test('POST prolonger : + 24 h pour le groupe et les places bloquées, rappel remis, nouveau délai écrit ; 7 jours au plus', () => avecEnvois(async envois => {
  const b = ouvert(), r = JSON.parse((await poster({ id: 'eeeeeeeeeeee', action: 'prolonger' })).body), attendu = new Date(Date.parse(futur) + 86400e3).toISOString();
  assert.equal(r.expire, attendu); assert.deepEqual([ligne(b).expire, ligne(b).rappel], [attendu, false]);
  assert.deepEqual(b.tables.event_ticket_reservations.map(x => x.expires_at), [futur, attendu, attendu]);
  assert.deepEqual(envois.map(m => m.to), ['ana@x.co', 'bob@x.co']); assert.match(envois[0].html, new RegExp(require('../netlify/functions/lib/groupes.js').dateLimite(attendu)));
  ouvert(futur, new Date(Date.now() - 6 * 86400e3).toISOString());
  assert.deepEqual((x => [x.statusCode, JSON.parse(x.body).code])(await poster({ id: 'eeeeeeeeeeee', action: 'prolonger' })), [409, 'maximum']);
  ouvert(passe); assert.equal((await poster({ id: 'eeeeeeeeeeee', action: 'prolonger' })).statusCode, 409);
}));

test('POST relancer : e-mail refusé → dit, rien n’est noté', () => avecEnvois(async () => {
  const b = ouvert(); assert.equal((await poster({ id: 'eeeeeeeeeeee', action: 'relancer' })).statusCode, 502); assert.ok(!ligne(b).relances);
}, () => true));

test('un ami ajouté pendant l’envoi des relances n’est pas effacé', async () => {
  const b = ouvert(), avant = fonction.envoyer;
  fonction.envoyer = async () => { const g = ligne(b); if (g.parts.length === 3) b.tables.app_settings[0].value = JSON.stringify({ ...g, parts: [...g.parts, { nom: 'Eve', email: 'eve@x.co', t: 'j'.repeat(20) + 'Eve' }] }); };
  try { assert.equal((await poster({ id: 'eeeeeeeeeeee', action: 'relancer' })).statusCode, 200); } finally { fonction.envoyer = avant; }
  assert.deepEqual(ligne(b).parts.map(p => p.nom), ['Lio', 'Ana', 'Bob', 'Eve']);
  assert.deepEqual(Object.keys(ligne(b).relances), ['1', '2']);
});

test('liste de 40 groupes : les statuts sont lus ensemble, pas un appel par groupe', async () => {
  const ids = Array.from({ length: 40 }, (_, i) => 'f'.repeat(10) + String(i).padStart(2, '0'));
  const b = fausseBase({ app_settings: ids.map(id => groupe(id, '2026-12-01T10:00:00Z', futur, ['Lio', 'Ana'])), event_ticket_reservations: ids.map(id => resa(id, 1, 'paid', futur)) });
  let n = 0; const from = b.from; b.from = t => { if (t === 'event_ticket_reservations') n++; return from(t); };
  utiliserBase(b);
  const { groupes } = JSON.parse((await appel()).body);
  assert.equal(groupes.length, 40); assert.ok(groupes.every(g => g.payees === 1));
  assert.ok(n <= 1, n + ' lectures');
});
