// QR par pass (maquette B) : VIP = un seul QR or valable une fois à chaque soirée ; Elite = un QR orange par soirée
// choisie ; 3X = un QR cyan par soirée choisie. Codes : MKN-<corps>-V01…, -E01…, -X01… ; QR VIP montré : MKN-<corps>-V.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase, fauxModule } from './aide-fonctions.mjs';

const qrAppels = [];
fauxModule('qrcode', { toBuffer: async (t, o) => { qrAppels.push({ t, o }); return Buffer.from('qr'); }, toDataURL: async (t, o) => { qrAppels.push({ t, o }); return 'data:image/png;base64,cXI='; } });
const require = createRequire(import.meta.url);
const env = () => Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk_test_cle', SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', ADMIN_SESSION_SECRET: 'secret-de-test' });
env();
const muet = async f => { const e = console.error, l = console.log; console.error = () => {}; console.log = () => {}; try { return await f(); } finally { console.error = e; console.log = l; } };
const session = (id, metadata = {}) => ({ id, created: 1760000000, amount_total: 14900, currency: 'eur', payment_status: 'paid', customer_details: { name: 'Ama', email: 'ama@example.com' }, metadata });
const ligne = (ticket_id, quantity = 1) => ({ description: ticket_id, quantity, amount_subtotal: 14900 * quantity, price: { product: { metadata: { ticket_id, tier_id: 'pass_r1' } } } });
const pcs = () => require('../netlify/functions/lib/process-checkout-session.js');
const cp = () => require('../netlify/functions/lib/code-pass.js');
const base0 = () => { const b = fausseBase({ event_orders: [], event_tickets: [], event_ticket_reservations: [], app_settings: [] }, { reel: true }); utiliserBase(b); return b; };

test('VIP : une ligne par soirée, toutes du même code VIP (…-V01, …-V02…)', async () => {
  const b = base0();
  await muet(() => pcs().saveTicketsToSupabase(session('cs_vip_1'), [ligne('pt27_pass_all')]));
  const codes = b.tables.event_tickets.map(t => t.ticket_code);
  assert.ok(codes.length >= 13, codes.length + ' lignes');
  codes.forEach(c => assert.match(c, /^MKN-[A-Z0-9]{10}-V\d{2}$/, c));
  assert.equal(new Set(codes.map(c => cp().codeVip(c))).size, 1, 'un seul code VIP');
  assert.equal(new Set(b.tables.event_tickets.map(t => t.ticket_id)).size, codes.length, 'une soirée par ligne');
});

test('VIP ×2 : deux personnes, deux codes VIP différents', async () => {
  const b = base0();
  await muet(() => pcs().saveTicketsToSupabase(session('cs_vip_2'), [ligne('pt27_pass_all', 2)]));
  assert.equal(new Set(b.tables.event_tickets.map(t => cp().codeVip(t.ticket_code))).size, 2);
});

test('Elite et 3X : un code par soirée choisie, lettre E (orange) et X (cyan)', async () => {
  const b = base0();
  const cinq = ['pt27_welcome_party', 'pt27_red_flag_party', 'pt27_closing_night', 'pt27_all_white_night', 'pt27_rnb_day_party'];
  const s = session('cs_choix_1', { pkg_events_pt27_pass_5: JSON.stringify(cinq), pkg_events_pt27_pass_3: JSON.stringify(cinq.slice(0, 3)) });
  await muet(() => pcs().saveTicketsToSupabase(s, [ligne('pt27_pass_5'), ligne('pt27_pass_3')]));
  const codes = b.tables.event_tickets.map(t => t.ticket_code);
  assert.equal(codes.filter(c => /-E\d{2}$/.test(c)).length, 5, codes.join());
  assert.equal(codes.filter(c => /-X\d{2}$/.test(c)).length, 3, codes.join());
  assert.equal(cp().genre(codes.find(c => /-E01$/.test(c))), 'elite');
  assert.equal(cp().genre(codes.find(c => /-X01$/.test(c))), 'trois');
});

test('commande VIP déjà enregistrée avec les codes d’avant : rejouée sans doublon, codes gardés', async () => {
  const s = session('cs_vip_ancien');
  const b = base0();
  await muet(() => pcs().saveTicketsToSupabase(s, [ligne('pt27_pass_all')]));
  const n = b.tables.event_tickets.length;
  b.tables.event_tickets.forEach((t, i) => { t.ticket_code = pcs().buildTicketCode(s.id, i); });
  const avant = b.tables.event_tickets.map(t => t.ticket_code).sort();
  await muet(() => pcs().saveTicketsToSupabase(s, [ligne('pt27_pass_all')]));
  assert.equal(b.tables.event_tickets.length, n, 'pas de doublon');
  assert.deepEqual(b.tables.event_tickets.map(t => t.ticket_code).sort(), avant);
});

/* ---------- scan ---------- */
const { createAdminToken } = require('../netlify/functions/lib/admin-auth.js');
const jeton = { authorization: 'Bearer ' + createAdminToken('lea') };
async function appeler(fichier, evt) {
  const vrai = globalThis.fetch, err = console.error;
  globalThis.fetch = async () => new Response('[]'); console.error = () => {};
  try { return await require('../netlify/functions/' + fichier).handler({ headers: jeton, ...evt }); }
  finally { globalThis.fetch = vrai; console.error = err; }
}
const vipLignes = (statut = 'valid') => ['pt27_welcome_party', 'pt27_red_flag_party'].map((id, i) => ({ ticket_code: `MKN-ABCDEFGHJK-V0${i + 1}`, ticket_id: id, event_name: id, status: statut, checked_in: false, holder_name: 'Ama', created_at: '2027-01-01T00:00:00Z' }));
const entrer = (ticket, eventId) => appeler('check-in-ticket.js', { httpMethod: 'POST', body: JSON.stringify({ ticket, eventId, eventName: '' }) });

test('scan : le QR VIP entre une fois à chaque soirée, pas deux fois à la même', async () => {
  const b = fausseBase({ event_tickets: vipLignes(), app_settings: [] }); utiliserBase(b);
  const a = await entrer('MKN-ABCDEFGHJK-V', 'pt27_welcome_party');
  assert.equal(a.statusCode, 200, a.body);
  assert.equal(b.tables.event_tickets[0].checked_in, true);
  assert.equal(b.tables.event_tickets[1].checked_in, false, 'l’autre soirée reste à scanner');
  const deux = await entrer('MKN-ABCDEFGHJK-V', 'pt27_welcome_party');
  assert.equal(deux.statusCode, 409); assert.equal(JSON.parse(deux.body).status, 'already_checked_in');
  const c = await entrer('MKN-ABCDEFGHJK-V', 'pt27_red_flag_party');
  assert.equal(c.statusCode, 200, c.body);
});

test('scan : QR VIP à une soirée hors du pass = mauvaise soirée ; VIP remboursé = refusé', async () => {
  utiliserBase(fausseBase({ event_tickets: vipLignes(), app_settings: [] }));
  const r = await entrer('MKN-ABCDEFGHJK-V', 'dc_welcome_party');
  assert.equal(r.statusCode, 409); assert.equal(JSON.parse(r.body).status, 'wrong_event');
  utiliserBase(fausseBase({ event_tickets: vipLignes('refunded'), app_settings: [] }));
  const s = await entrer('MKN-ABCDEFGHJK-V', 'pt27_welcome_party');
  assert.equal(s.statusCode, 409); assert.equal(JSON.parse(s.body).status, 'refunded');
});

test('vérification sans entrée : le QR VIP se lit pour la soirée choisie', async () => {
  utiliserBase(fausseBase({ event_tickets: vipLignes(), app_settings: [] }));
  const r = await appeler('validate-ticket.js', { httpMethod: 'GET', queryStringParameters: { ticket: 'MKN-ABCDEFGHJK-V', eventId: 'pt27_red_flag_party' } });
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(JSON.parse(r.body).ticket.ticket_code, 'MKN-ABCDEFGHJK-V02');
});

test('image du QR : VIP en or, Elite en orange, 3X en cyan', async () => {
  utiliserBase(fausseBase({ event_tickets: [...vipLignes(), { ticket_code: 'MKN-ZZZZZZZZZZ-E01', status: 'valid' }, { ticket_code: 'MKN-YYYYYYYYYY-X01', status: 'valid' }] }));
  for (const [code, couleur] of [['MKN-ABCDEFGHJK-V', '#6B4E0A'], ['MKN-ZZZZZZZZZZ-E01', '#B84E06'], ['MKN-YYYYYYYYYY-X01', '#08706C']]) {
    qrAppels.length = 0;
    const r = await appeler('ticket-qr.js', { httpMethod: 'GET', queryStringParameters: { ticket: code } });
    assert.equal(r.statusCode, 200, code + ' ' + r.body);
    assert.equal(qrAppels[0].o.color.dark, couleur, code);
    assert.ok(qrAppels[0].t.endsWith(encodeURIComponent(code)), qrAppels[0].t);
  }
});

test('regrouper : les lignes d’un VIP deviennent un seul billet avec ses soirées ; Elite reste un billet par soirée', () => {
  const l = [...vipLignes(), { ticket_code: 'MKN-ZZZZZZZZZZ-E01', ticket_id: 'pt27_closing_night', event_name: 'Closing', status: 'valid' }];
  const r = cp().regrouper(l, () => 'VIP Infinite Pass');
  assert.equal(r.length, 2);
  assert.equal(r[0].ticket_code, 'MKN-ABCDEFGHJK-V'); assert.equal(r[0].genre, 'vip'); assert.equal(r[0].soirees.length, 2);
  assert.equal(r[1].genre, 'elite');
});

test('e-mail du pass : VIP = un seul QR or ; Elite = un QR orange par soirée', async () => {
  Object.assign(process.env, { RESEND_API_KEY: 're_x', TICKET_FROM_EMAIL: 'billets@example.com' });
  utiliserBase(fausseBase({ app_settings: [] }));
  const { sendBundleTicketEmail } = require('../netlify/functions/send-ticket-email.js');
  const corps = [];
  const vrai = globalThis.fetch;
  globalThis.fetch = async (u, o) => { corps.push(JSON.parse(o.body)); return new Response(JSON.stringify({ id: 'e1' })); };
  qrAppels.length = 0;
  try {
    await sendBundleTicketEmail({ event: { headers: { host: 'makenaevents.com' } }, to: 'ama@example.com', tickets: [...vipLignes(), { ticket_code: 'MKN-ZZZZZZZZZZ-E01', ticket_id: 'pt27_closing_night', event_name: 'Closing Night', status: 'valid' }] });
  } finally { globalThis.fetch = vrai; }
  const m = corps[0];
  assert.deepEqual(m.attachments.map(a => a.filename), ['MKN-ABCDEFGHJK-V.png', 'MKN-ZZZZZZZZZZ-E01.png']);
  assert.deepEqual(qrAppels.map(q => q.o.color && q.o.color.dark), ['#6B4E0A', '#B84E06']);
  assert.match(m.html, /pt27_red_flag_party|Red Flag/i, 'les soirées du VIP sont listées');
});

test('page /ticket : le code VIP montre un seul billet avec ses soirées et leur état d’entrée', async () => {
  const lignes = vipLignes(); lignes[0].checked_in = true;
  utiliserBase(fausseBase({ event_tickets: lignes, app_settings: [] }));
  const r = await appeler('public-ticket.js', { httpMethod: 'GET', headers: {}, queryStringParameters: { ticket: 'MKN-ABCDEFGHJK-V' } });
  assert.equal(r.statusCode, 200, r.body);
  const t = JSON.parse(r.body).ticket;
  assert.equal(t.genre, 'vip'); assert.equal(t.code, 'MKN-ABCDEFGHJK-V');
  assert.equal(t.soirees.length, lignes.length);
  assert.equal(t.soirees[0].checkedIn, true); assert.equal(t.soirees[1].checkedIn, false);
});

/* Soirée ajoutée au VIP après l'achat : les VIP déjà vendus y ont accès, avec le même QR. */
const vipAncien = (statut = 'valid') => vipLignes(statut).map(l => ({ ...l, order_id: 7, holder_email: 'ama@example.com', ticket_tier_id: 'pass_r1', ticket_tier_name: 'Release 1', ticket_tier_amount: 14900 }));
const vs = () => require('../netlify/functions/lib/vip-soirees.js');

test('soirée ajoutée : un VIP acheté avant reçoit toutes les soirées actuelles du pass, même code VIP', async () => {
  const b = fausseBase({ event_tickets: vipAncien(), app_settings: [] }, { reel: true }); utiliserBase(b);
  const ajout = await vs().completerVip(null, 'MKN-ABCDEFGHJK-V');
  const t = b.tables.event_tickets;
  assert.ok(ajout > 0, 'lignes ajoutées : ' + ajout);
  assert.equal(new Set(t.map(l => l.ticket_id)).size, t.length, 'une ligne par soirée, sans doublon');
  t.forEach(l => assert.equal(cp().codeVip(l.ticket_code), 'MKN-ABCDEFGHJK-V'));
  assert.ok(t.some(l => l.ticket_code === 'MKN-ABCDEFGHJK-V03'), 'numérotation qui suit');
  const n = t.find(l => l.ticket_code === 'MKN-ABCDEFGHJK-V03');
  assert.equal(n.order_id, 7); assert.equal(n.holder_name, 'Ama'); assert.equal(n.status, 'valid');
  assert.equal(await vs().completerVip(null, 'MKN-ABCDEFGHJK-V'), 0, 'deuxième passage : rien à ajouter');
});

test('soirée ajoutée : le QR VIP d’avant entre à la nouvelle soirée dès le scan', async () => {
  const b = fausseBase({ event_tickets: vipAncien(), app_settings: [] }, { reel: true }); utiliserBase(b);
  const r = await entrer('MKN-ABCDEFGHJK-V', 'pt27_all_white_night');
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(b.tables.event_tickets.find(l => l.ticket_id === 'pt27_all_white_night').checked_in, true);
});

test('soirée ajoutée : un VIP remboursé ne reçoit rien ; une soirée hors du pass reste refusée', async () => {
  const b = fausseBase({ event_tickets: vipAncien('refunded'), app_settings: [] }, { reel: true }); utiliserBase(b);
  assert.equal(await vs().completerVip(null, 'MKN-ABCDEFGHJK-V'), 0);
  assert.equal(b.tables.event_tickets.length, 2);
  utiliserBase(fausseBase({ event_tickets: vipAncien(), app_settings: [] }, { reel: true }));
  const r = await entrer('MKN-ABCDEFGHJK-V', 'dc_welcome_party');
  assert.equal(r.statusCode, 409); assert.equal(JSON.parse(r.body).status, 'wrong_event');
});

test('tâche horaire : tous les VIP vendus sont complétés', async () => {
  const autre = vipAncien().map(l => ({ ...l, ticket_code: l.ticket_code.replace('ABCDEFGHJK', 'ZZZZZZZZZZ'), order_id: 8 }));
  const b = fausseBase({ event_tickets: [...vipAncien(), ...autre], app_settings: [] }, { reel: true }); utiliserBase(b);
  const r = await appeler('vip-soirees.js', { httpMethod: 'POST', body: '{}' });
  assert.equal(r.statusCode, 200, r.body);
  for (const c of ['MKN-ABCDEFGHJK-V', 'MKN-ZZZZZZZZZZ-V']) assert.ok(b.tables.event_tickets.filter(l => cp().codeVip(l.ticket_code) === c).length > 2, c);
});
