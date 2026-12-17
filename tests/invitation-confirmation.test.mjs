// Confirmation : lien d'invitation dans le talon du billet (maquette 4), lien à copier ;
// la page n'a plus l'aide « Save the QR codes… » ni le bouton « See upcoming events ».
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serveur, chromium, horsLigne } from './aide.mjs';

const QR = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const commande = invitation => ({
  order: { id: 'cs_1', customerName: 'Keisha Brown', customerEmail: 'k@mail.com', quantity: 1, emailDelivery: { sent: true },
    itemsPurchased: [{ ticketId: 'pw-welcome', name: 'Welcome Party', date: '2027-06-05', quantity: 1 }], ...(invitation ? { invitation } : {}) },
  tickets: [{ eventName: 'Welcome Party', eventDate: 'Sat 5 Jun', holderName: 'Keisha B', qrCode: QR, code: 'MK-1', status: 'Valid' }],
});
const OFFRES = { soirees: [{ id: 'pw-welcome', nom: 'Welcome Party', date: '2027-06-05', quand: '2027-06-05', href: '/portimao#programme', image: '', groupe: '/portimao', ville: 'Portimão', prix: 1500, devise: 'eur' }], passes: [] };

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

async function ouvrir(invitation, largeur = 375) {
  const ctx = await b.newContext({ viewport: { width: largeur, height: 812 } }); await horsLigne(ctx);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: srv.url });
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route('**/.netlify/functions/get-checkout-session*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(commande(invitation)) }));
  await p.route('**/.netlify/functions/offres*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  await p.route('**/.netlify/functions/ticket-availability*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ events: [] }) }));
  await p.goto(srv.url + '/checkout-success?session_id=cs_1');
  await p.waitForSelector('[data-cmd-amis]:not([hidden])');
  return p;
}

test('page de confirmation : plus d’aide « Save the QR codes » ni de bouton « See upcoming events »', async () => {
  const d = JSON.parse(readFileSync(new URL('../donnees/pages/checkout-success.json', import.meta.url)));
  assert.equal(d.aide, undefined); assert.equal(d.bouton, undefined);
  const p = await ouvrir(null);
  const t = await p.textContent('main');
  assert.doesNotMatch(t, /Save the QR codes/); assert.doesNotMatch(t, /See upcoming events/);
});

test('invitation active : billet cadeau (seuil, progression), lien de la destination avec ?i=, bouton copier puis partage', async () => {
  const p = await ouvrir({ code: 'k3v9q2ma', seuil: 4, faites: 1 });
  const bloc = p.locator('[data-cmd-invit]');
  assert.equal(await bloc.isVisible(), true);
  assert.match(await bloc.textContent(), /Bring 4, party free/);
  assert.equal(await p.locator('[data-cmd-invit] .cmd-iv-pt.on').count(), 1, 'une soirée déjà comptée');
  assert.equal(await p.locator('[data-cmd-invit] .cmd-iv-pt').count(), 4);
  const lien = (await p.textContent('[data-cmd-invit-lien]')).trim();
  assert.equal(lien, new URL(srv.url).host + '/portimao?i=k3v9q2ma');
  await p.click('[data-cmd-invit-copier]');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), srv.url + '/portimao?i=k3v9q2ma');
  await p.waitForFunction(() => /copied/i.test(document.querySelector('[data-cmd-invit-etat]').textContent));
  assert.equal(await p.locator('[data-cmd-story-partage]').count(), 1, 'la story porte le lien');
  assert.deepEqual(p.errs, []);
});

test('invitation coupée : aucun bloc', async () => {
  const p = await ouvrir(null);
  assert.equal(await p.locator('[data-cmd-invit]').count(), 0);
});

/* mise en page du talon (375/1280, cibles, textes) : tests/confirmation-talon.test.mjs */

test('admin : le bloc d’invitation de la page se coupe dans Pages (en plus de l’interrupteur Réglages › Invitations)', async () => {
  const { rendre, schema } = await import('../netlify/functions/lib/site/modeles/commande.mjs');
  const champ = schema.find(c => c.cle === 'invitation');
  assert.equal(champ.type, 'booleen'); assert.equal(champ.defaut, true);
  const ctx = { marque: { nom: 'Makena' } }, d = { type: 'merci', titre: 'Your tickets' };
  assert.match(rendre(d, ctx).corps, /data-cmd-invit-zone/);
  assert.doesNotMatch(rendre({ ...d, invitation: false }, ctx).corps, /data-cmd-invit-zone/);
});

test('devenir ambassadeur : lien vers /ambassador sous le lien d’invitation quand proposé, absent sinon', async () => {
  const p = await ouvrir({ code: 'k3v9q2ma', seuil: 4, faites: 1, ambassadeur: true });
  const a = p.locator('[data-cmd-invit-amb]');
  assert.equal(await a.isVisible(), true);
  assert.equal(new URL(await a.evaluate(x => x.href)).pathname, '/ambassador');
  assert.match(await a.textContent(), /ambassador/i);
  const h = await a.evaluate(x => x.getBoundingClientRect().height);
  assert.ok(h >= 44, 'cible ' + h);
  await p.screenshot({ path: '/tmp/claude-0/s/696797096593/scratchpad/invit-amb-375.png', fullPage: false, clip: await p.locator('[data-cmd-talon]').boundingBox() });
  const q = await ouvrir({ code: 'k3v9q2ma', seuil: 4, faites: 1, ambassadeur: false });
  assert.equal(await q.locator('[data-cmd-invit-amb]').count(), 0);
  assert.deepEqual(p.errs, []);
});
