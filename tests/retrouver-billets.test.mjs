// Find my ticket : l'acheteur tape son e-mail sur /ticket et reçoit un lien vers chacun de ses billets à venir.
// La réponse est toujours la même (on ne révèle jamais si l'e-mail a acheté), un seul e-mail est envoyé, et seulement à l'acheteur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fausseBase, utiliserBase } from './aide-fonctions.mjs';
import { rendu, chromium, serveur, horsLigne } from './aide.mjs';

const require = createRequire(import.meta.url);
const { handler } = require('../netlify/functions/retrouver-billets.js');
const emails = require('../netlify/functions/lib/emails-site.js');

const plus = j => new Date(Date.now() + j * 864e5).toISOString().slice(0, 10);
const billet = (code, email, o = {}) => ({ ticket_code: code, ticket_id: 'pt27_welcome_party', event_name: 'Welcome Party', event_date: plus(30), event_time: '22:00', ticket_tier_name: 'Community', holder_name: 'Ana', holder_email: email, status: 'valid', ...o });
const BILLETS = [
  billet('MK-AAA111', 'Ana@Exemple.com'),
  billet('MK-BBB222', 'ana@exemple.com', { ticket_id: 'zz_inconnu', event_name: 'Sunday Funday', event_date: plus(31) }),
  billet('MK-ANNULE', 'ana@exemple.com', { status: 'refunded' }),
  billet('MK-PASSE1', 'ana@exemple.com', { event_date: plus(-10) }),
  billet('MK-AUTRE1', 'bob@exemple.com'),
];

let ip = 0;
const envoi = (corps, adresse) => handler({ httpMethod: 'POST', headers: { 'x-nf-client-connection-ip': adresse || `10.7.0.${++ip}`, host: 'makenaevents.com' }, body: JSON.stringify(corps) });

async function avecResend(fn) {
  const appels = [], vrai = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    if (String(u).includes('api.resend.com')) { appels.push(JSON.parse(o.body)); return new Response(JSON.stringify({ id: 'e1' })); }
    return new Response('[]');
  };
  Object.assign(process.env, { SUPABASE_URL: 'https://base.test', SUPABASE_SERVICE_ROLE_KEY: 'cle', RESEND_API_KEY: 're', TICKET_FROM_EMAIL: 'tickets@makenaevents.com' });
  utiliserBase(fausseBase({ event_tickets: BILLETS.map(b => ({ ...b })), app_settings: [] }));
  try { return { r: await fn(), appels }; } finally {
    globalThis.fetch = vrai; emails.oublierEmails();
    for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'RESEND_API_KEY', 'TICKET_FROM_EMAIL']) delete process.env[k];
  }
}

test('e-mail acheteur : un seul e-mail, un lien par billet valide à venir (casse ignorée), rien d’autre', async () => {
  const { r, appels } = await avecResend(() => envoi({ email: ' ANA@exemple.com ' }));
  assert.equal(r.statusCode, 200, r.body);
  assert.equal(appels.length, 1);
  const m = appels[0];
  assert.deepEqual([].concat(m.to), ['ana@exemple.com']);
  assert.equal(m.from, 'tickets@makenaevents.com');
  assert.match(m.html, /\/ticket\?ticket=MK-AAA111/);
  assert.match(m.html, /\/ticket\?ticket=MK-BBB222/);
  assert.doesNotMatch(m.html, /MK-ANNULE|MK-PASSE1|MK-AUTRE1/);
  assert.match(m.html, /Sunday Funday/);
});

test('e-mail acheteur : chaque billet montre son QR, son code et un bouton Open my ticket, QR aussi en pièce jointe', async () => {
  const { appels } = await avecResend(() => envoi({ email: 'ana@exemple.com' }));
  const m = appels[0];
  for (const code of ['MK-AAA111', 'MK-BBB222']) {
    assert.match(m.html, new RegExp(`<img[^>]+src="https://makenaevents\\.com/\\.netlify/functions/ticket-qr\\?ticket=${code}"`), `QR affiché pour ${code}`);
    assert.match(m.html, new RegExp(`>${code}<`), `code lisible pour ${code}`);
  }
  assert.equal((m.html.match(/>Open my ticket</g) || []).length, 2, 'un bouton par billet');
  assert.deepEqual(m.attachments.map(a => a.filename).sort(), ['MK-AAA111.png', 'MK-BBB222.png']);
  assert.ok(m.attachments.every(a => a.content && a.content.length > 100), 'PNG en base64');
});

test('e-mail inconnu : même réponse, aucun e-mail envoyé', async () => {
  const connu = await avecResend(() => envoi({ email: 'ana@exemple.com' }));
  const inconnu = await avecResend(() => envoi({ email: 'personne@exemple.com' }));
  assert.equal(inconnu.r.statusCode, 200);
  assert.equal(inconnu.r.body, connu.r.body, 'réponse identique : on ne dit pas si l’e-mail a acheté');
  assert.equal(inconnu.appels.length, 0);
});

test('refus : e-mail invalide (400), GET (405), rafale depuis une même adresse (429)', async () => {
  const { r } = await avecResend(() => envoi({ email: 'pas-un-email' }));
  assert.equal(r.statusCode, 400);
  assert.equal((await handler({ httpMethod: 'GET', headers: {} })).statusCode, 405);
  const codes = [];
  await avecResend(async () => { for (let i = 0; i < 7; i++) codes.push((await envoi({ email: 'x@exemple.com' }, '10.8.8.8')).statusCode); });
  assert.deepEqual(codes.slice(0, 5), [200, 200, 200, 200, 200]);
  assert.equal(codes[6], 429);
});

test('e-mail « retrouver » modifiable dans Réglages › E-mails', async () => {
  assert.ok(emails.DEFAUTS_EMAILS.retrouver && emails.DEFAUTS_EMAILS.retrouver.sujet);
  const { REGLAGES } = await import('../netlify/functions/lib/site/reglages.mjs');
  assert.ok(REGLAGES.emails.schema.some(c => c.cle === 'retrouver'), 'groupe retrouver dans le schéma des e-mails');
});

test('/ticket sans code : formulaire Find my tickets (libellé, champ e-mail ≥ 16 px, bouton 44 px) qui envoie et confirme', async () => {
  const h = await rendu('/ticket');
  assert.match(h, /data-cmd-retrouver/);
  const srv = await serveur(), b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 375, height: 812 } }); await horsLigne(ctx);
    let corps = null;
    await ctx.route('**/.netlify/functions/retrouver-billets', r => { corps = JSON.parse(r.request().postData()); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    const p = await ctx.newPage(); await p.goto(srv.url + '/ticket');
    const f = p.locator('[data-cmd-retrouver]');
    await f.waitFor();
    const m = await p.evaluate(() => {
      const i = document.querySelector('[data-cmd-retrouver] input[type=email]'), btn = document.querySelector('[data-cmd-retrouver] button');
      return { label: !!(i.labels && i.labels.length), taille: parseFloat(getComputedStyle(i).fontSize), h: btn.getBoundingClientRect().height, auto: i.autocomplete, msg: document.querySelector('[data-cmd-message]').textContent };
    });
    assert.ok(m.label, 'champ avec libellé visible');
    assert.ok(m.taille >= 16, `champ ≥ 16 px (${m.taille})`);
    assert.ok(m.h >= 44, `bouton ≥ 44 px (${m.h})`);
    assert.equal(m.auto, 'email');
    assert.doesNotMatch(m.msg, /Missing ticket code/, 'plus de cul-de-sac');
    await p.fill('[data-cmd-retrouver] input[type=email]', 'ana@exemple.com');
    await p.click('[data-cmd-retrouver] button');
    await p.waitForFunction(() => /inbox/i.test(document.querySelector('[data-cmd-message]').textContent));
    assert.deepEqual(corps, { email: 'ana@exemple.com' });
    await ctx.close();
  } finally { await b.close(); srv.close(); }
});

test('5 pass VIP de 13 soirées (65 billets) : un QR par pass, aucun pass coupé', async () => {
  const lot = Array.from({ length: 5 }, (_, p) => Array.from({ length: 13 }, (_, s) => billet(`MKN-PASSE${p}-V${String(s + 1).padStart(2, '0')}`, 'vip@exemple.com', { ticket_id: 's' + s, event_date: plus(30 + s) }))).flat();
  BILLETS.push(...lot);
  try {
    const { appels } = await avecResend(() => envoi({ email: 'vip@exemple.com' }));
    const html = appels[0].html;
    assert.equal((html.match(/13 parties/g) || []).length, 5);
    assert.equal(appels[0].attachments.length, 5);
  } finally { BILLETS.splice(-lot.length); }
});
