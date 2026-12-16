// Confirmation : bloc « lien d'invitation » (maquette 3, billet cadeau) avec le lien à copier (maquette 2) ;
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
  assert.match(await bloc.textContent(), /1 free night/i);
  assert.equal(await p.locator('[data-cmd-invit] .cmd-iv-pt.on').count(), 1, 'une soirée déjà comptée');
  assert.equal(await p.locator('[data-cmd-invit] .cmd-iv-pt').count(), 4);
  const lien = (await p.textContent('[data-cmd-invit-lien]')).trim();
  assert.equal(lien, new URL(srv.url).host + '/portimao?i=k3v9q2ma');
  await p.click('[data-cmd-invit-copier]');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), srv.url + '/portimao?i=k3v9q2ma');
  await p.waitForFunction(() => /copied/i.test(document.querySelector('[data-cmd-invit-etat]').textContent));
  assert.equal(await p.locator('[data-cmd-invit-partage]').count(), 1);
  assert.deepEqual(p.errs, []);
});

test('invitation coupée : aucun bloc', async () => {
  const p = await ouvrir(null);
  assert.equal(await p.locator('[data-cmd-invit]').count(), 0);
});

test('375 et 1280 px : pas de débordement, titres sur une ligne, lien et bouton Send sur une ligne, cibles ≥ 44 px, texte ≥ 12 px', async () => {
  for (const l of [375, 1280]) {
    const p = await ouvrir({ code: 'k3v9q2ma', seuil: 4, faites: 0 }, l);
    const r = await p.evaluate(() => {
      const bl = document.querySelector('[data-cmd-invit]');
      const h = bl.querySelector('h2'), lh = parseFloat(getComputedStyle(h).lineHeight) || 20;
      return { of: document.documentElement.scrollWidth > innerWidth, deux: h.getBoundingClientRect().height > lh * 1.5,
        ligne: (() => { const a = bl.querySelector('.cmd-iv-ln').getBoundingClientRect(), b = bl.querySelector('[data-cmd-invit-partage]').getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < 2 && b.left >= a.right; })(),
        nom: bl.querySelector('[data-cmd-invit-partage]').getAttribute('aria-label') || bl.querySelector('[data-cmd-invit-partage]').textContent.trim(),
        cibles: [...bl.querySelectorAll('button')].map(x => Math.round(Math.min(x.getBoundingClientRect().width, x.getBoundingClientRect().height))),
        petit: [...bl.querySelectorAll('*')].filter(e => e.childElementCount === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.textContent) };
    });
    assert.equal(r.of, false, l + ' déborde'); assert.equal(r.deux, false, l + ' titre sur 2 lignes');
    assert.ok(r.cibles.every(c => c >= 44), l + ' ' + r.cibles); assert.deepEqual(r.petit, []);
    assert.ok(r.ligne, l + ' : lien et bouton Send sur une seule ligne'); assert.match(r.nom, /Send my link/);
  }
});

test('admin : le bloc d’invitation de la page se coupe dans Pages (en plus de l’interrupteur Réglages › Invitations)', async () => {
  const { rendre, schema } = await import('../netlify/functions/lib/site/modeles/commande.mjs');
  const champ = schema.find(c => c.cle === 'invitation');
  assert.equal(champ.type, 'booleen'); assert.equal(champ.defaut, true);
  const ctx = { marque: { nom: 'Makena' } }, d = { type: 'merci', titre: 'Your tickets' };
  assert.match(rendre(d, ctx).corps, /data-cmd-invit-zone/);
  assert.doesNotMatch(rendre({ ...d, invitation: false }, ctx).corps, /data-cmd-invit-zone/);
});
