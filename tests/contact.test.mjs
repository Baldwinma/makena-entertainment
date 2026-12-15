// Contact : plus aucune adresse e-mail affichée sur le site ; on écrit un message depuis /contact, reçu par l'adresse réglée dans l'admin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chromium, serveur, horsLigne } from './aide.mjs';
const require = createRequire(import.meta.url);
const emails = require('../netlify/functions/lib/emails-site.js');
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

const PAGES = ['/', '/contact', '/ambassador', '/sign-up', '/privacy', '/refunds', '/terms', '/ticket', '/checkout-success', '/afronation-portimao-faq', '/portimao', '/jamaica', '/une-page-qui-nexiste-pas'];
test('aucune page publique n’affiche admin@makenaevents.com', async () => {
  for (const c of PAGES) {
    const h = await (await fetch(srv.url + c)).text();
    assert.ok(!/admin@makenaevents\.com/i.test(h), `${c} montre encore l’adresse`);
  }
});

test('/contact : formulaire « écrire un message » ; le pied y mène', async () => {
  const h = await (await fetch(srv.url + '/contact')).text();
  assert.match(h, /data-formulaire="contact"/);
  for (const n of ['name', 'email', 'topic', 'message']) assert.match(h, new RegExp(`name="${n}"`), n);
  assert.match(h, /<footer[\s\S]*href="\/contact"/);
});

test('/contact : envoi du message, erreur puis succès, sans débordement à 375 px', async () => {
  const ctx = await b.newContext({ viewport: { width: 375, height: 800 } }); await horsLigne(ctx);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.url + '/contact');
  const envois = []; let statut = 500;
  await p.route('**/.netlify/functions/contact-message', r => { envois.push(JSON.parse(r.request().postData())); r.fulfill({ status: statut, contentType: 'application/json', body: JSON.stringify(statut === 200 ? { ok: true } : { error: 'Try again.' }) }); });
  await p.click('[data-etape="name"] .fo-cv-ok');
  assert.equal(await p.getAttribute('#name', 'aria-invalid'), 'true');
  assert.equal(envois.length, 0);
  await p.fill('#name', 'Keisha B'); await p.press('#name', 'Enter');
  await p.fill('#email', 'k@mail.com'); await p.press('#email', 'Enter');
  await p.click('.fo-cv-ch button[data-v="tickets"]');
  await p.click('[data-formulaire] button[type="submit"]');
  assert.equal(await p.getAttribute('#message', 'aria-invalid'), 'true');
  assert.equal(envois.length, 0);
  await p.fill('#message', 'My QR code did not arrive after paying.');
  await p.click('[data-formulaire] button[type="submit"]');
  await p.waitForFunction(() => document.querySelector('[data-formulaire-err]').textContent.includes('Try again'));
  statut = 200;
  await p.click('[data-formulaire] button[type="submit"]');
  await p.waitForSelector('[data-formulaire-ok]:not([hidden])');
  assert.deepEqual(envois[1], { name: 'Keisha B', email: 'k@mail.com', topic: 'tickets', message: 'My QR code did not arrive after paying.', website: '' });
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  assert.deepEqual(errs, []);
  await ctx.close();
});

function reseau() {
  const envois = []; const vrai = globalThis.fetch;
  globalThis.fetch = async (u, o) => { if (String(u).includes('api.resend.com')) { envois.push(JSON.parse(o.body)); return new Response('{"id":"e1"}'); } return new Response('[]'); };
  process.env.RESEND_API_KEY = 're'; process.env.TICKET_FROM_EMAIL = 'tickets@makenaevents.com';
  return { envois, fin: () => { globalThis.fetch = vrai; emails.oublierEmails(); delete process.env.RESEND_API_KEY; delete process.env.TICKET_FROM_EMAIL; } };
}
const appel = (corps, methode = 'POST') => require('../netlify/functions/contact-message.js').handler({ httpMethod: methode, headers: {}, body: JSON.stringify(corps) });
const BON = { name: 'Keisha', email: 'k@mail.com', topic: 'trips', message: 'Is there space on the Jamaica trip?', website: '' };

test('fonction contact-message : envoie à l’adresse réglée, répondre au visiteur, texte échappé', async () => {
  const n = reseau();
  try {
    emails.appliquerEmails({ messages: { destinataire: 'equipe@example.com' } });
    const r = await appel({ ...BON, message: 'Hi <b>there</b>, is there space?' });
    assert.equal(r.statusCode, 200);
    assert.equal(n.envois.length, 1);
    assert.equal(n.envois[0].to, 'equipe@example.com');
    assert.equal(n.envois[0].reply_to, 'k@mail.com');
    assert.ok(!n.envois[0].html.includes('<b>there</b>'), 'html échappé');
  } finally { n.fin(); }
});

test('fonction contact-message : refus propres (méthode, e-mail, message court ou trop long, sujet inconnu), robot ignoré', async () => {
  const n = reseau();
  try {
    assert.equal((await appel(BON, 'GET')).statusCode, 405);
    assert.equal((await appel({ ...BON, email: 'pas-un-mail' })).statusCode, 400);
    assert.equal((await appel({ ...BON, message: 'hi' })).statusCode, 400);
    assert.equal((await appel({ ...BON, message: 'x'.repeat(3001) })).statusCode, 400);
    assert.equal((await appel({ ...BON, topic: 'hack' })).statusCode, 400);
    assert.equal((await appel({ ...BON, website: 'http://spam' })).statusCode, 200);
    assert.equal(n.envois.length, 0);
  } finally { n.fin(); }
});

test('fonction contact-message : sans service d’e-mail, erreur 503 et non un faux succès', async () => {
  const r = await appel(BON);
  assert.equal(r.statusCode, 503);
});
