// Confirmation, maquette 4 « billet + talon partage » : billet avec couverture, infos sur 2 lignes (rien de coupé),
// QR codes + Calendar (.ics) ; talon = carte I'm going (miniature → fenêtre de réglages) fusionnée avec le lien d'invitation ;
// un seul bouton plein ; carte et invitation coupables dans l'admin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { serveur, chromium, horsLigne } from './aide.mjs';

const QR = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const commande = (invitation, extra = {}) => ({
  order: { id: 'cs_1', customerName: 'Keisha Brown', customerEmail: 'k@mail.com', quantity: 2, emailDelivery: { sent: true },
    itemsPurchased: [{ ticketId: 'pw-welcome', name: 'Welcome Party', date: '2027-06-05', quantity: 2 }], ...(invitation ? { invitation } : {}), ...extra },
  tickets: ['Keisha B', 'Ama K'].map((h, i) => ({ eventName: 'Welcome Party', eventDate: 'Sat 5 Jun 2027', eventTime: '10 PM – 4 AM', eventLocation: 'Portimão', holderName: h, qrCode: QR, code: 'MK-' + i, status: 'Valid' })),
});
const IMG = '/images/festival/portimao-2027/welcome-party.webp';
const so = (id, nom, date) => ({ id, nom, date, quand: date, href: '/portimao#programme', image: id === 'pw-welcome' ? IMG : '', groupe: '/portimao', ville: 'Portimão', prix: 1500, devise: 'eur' });
const OFFRES = { soirees: [so('pw-welcome', 'Welcome Party', '2027-06-05'), so('pw-sunday', 'Sunday Funday', '2027-06-06')], passes: [] };
const INV = { code: 'k3v9q2ma', seuil: 4, faites: 1 };

let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

/* page : réglages de l'admin simulés en réécrivant le HTML servi (carte coupée, invitation de page coupée) */
async function ouvrir({ invitation = INV, largeur = 375, carte = true, theme = 'light' } = {}) {
  const ctx = await b.newContext({ viewport: { width: largeur, height: 812 }, acceptDownloads: true }); await horsLigne(ctx);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: srv.url });
  await ctx.addInitScript(t => {
    localStorage.setItem('makena-theme', t);
    window.__partages = [];
    navigator.canShare = () => true;
    navigator.share = async d => { window.__partages.push({ text: d.text || '', url: d.url || '', files: (d.files || []).map(f => ({ name: f.name, type: f.type, size: f.size })), f: (d.files || [])[0] }); };
  }, theme);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route('**/.netlify/functions/get-checkout-session*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(commande(invitation)) }));
  await p.route('**/.netlify/functions/offres*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(OFFRES) }));
  await p.route('**/.netlify/functions/ticket-availability*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ events: [] }) }));
  if (!carte) await p.route('**/checkout-success*', async r => { const res = await r.fetch(); const h = (await res.text()).replace(/ data-cmd-carte="[^"]*"/, ''); await r.fulfill({ response: res, body: h }); });
  await p.goto(srv.url + '/checkout-success?session_id=cs_1');
  await p.waitForSelector('[data-cmd-ticket]:not([hidden])');
  await p.waitForSelector('[data-cmd-amis]:not([hidden])');
  return p;
}

test('billet : couverture de la soirée, nom puis 2 lignes (date · horaire, lieu · billets) sans texte coupé', async () => {
  const p = await ouvrir();
  await p.waitForSelector('[data-cmd-ticket] .cmd-tk-cv[src*="welcome-party"]');
  const r = await p.evaluate(() => {
    const z = document.querySelector('[data-cmd-ticket]');
    return { n: z.querySelector('.cmd-tk-n').textContent, l: [...z.querySelectorAll('.cmd-tk-d')].map(x => x.textContent),
      coupe: [...z.querySelectorAll('.cmd-tk-i *')].filter(x => x.scrollWidth > x.clientWidth + 1 || getComputedStyle(x).textOverflow === 'ellipsis').map(x => x.className) };
  });
  assert.equal(r.n, 'Welcome Party');
  assert.match(r.l[0], /Sat 5 Jun 2027 · 10 PM – 4 AM/);
  assert.match(r.l[1], /Portimão · 2 tickets/);
  assert.match(r.l.join(' '), /Keisha B/);
  assert.deepEqual(r.coupe, []);
  assert.deepEqual(p.errs, []);
});

test('Calendar : fichier .ics de la soirée (date et heure de début)', async () => {
  const p = await ouvrir();
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-cmd-cal]')]);
  const ics = readFileSync(await dl.path(), 'utf8');
  assert.match(dl.suggestedFilename(), /\.ics$/);
  assert.match(ics, /BEGIN:VCALENDAR/); assert.match(ics, /SUMMARY:Welcome Party/);
  assert.match(ics, /DTSTART:20270605T220000/); assert.match(ics, /LOCATION:Portimão/);
});

test('talon : carte en miniature, Bring 4 party free, 4 points dont 1 fait, lien ?i= à copier, un seul bouton plein', async () => {
  const p = await ouvrir();
  const t = p.locator('[data-cmd-invit]');
  await t.waitFor();
  assert.match(await t.textContent(), /Bring 4, party free/);
  assert.equal(await p.locator('[data-cmd-invit] .cmd-iv-pt').count(), 4);
  assert.equal(await p.locator('[data-cmd-invit] .cmd-iv-pt.on').count(), 1);
  assert.equal((await p.textContent('[data-cmd-invit-lien]')).trim(), new URL(srv.url).host + '/portimao?i=k3v9q2ma');
  await p.click('[data-cmd-invit-copier]');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), srv.url + '/portimao?i=k3v9q2ma');
  assert.equal(await p.locator('[data-cmd-ticket] [data-cmd-invit]').count(), 1, 'le talon est dans le billet');
  assert.equal(await p.locator('[data-cmd-story-mini] canvas').count(), 1);
  const pleins = await p.evaluate(() => {
    const acc = getComputedStyle(document.documentElement).getPropertyValue('--h-act').trim();
    const t = document.createElement('i'); t.style.color = acc; document.body.append(t); const rgb = getComputedStyle(t).color; t.remove();
    return [...document.querySelectorAll('main button, main a')].filter(x => x.offsetParent && getComputedStyle(x).backgroundColor === rgb).map(x => x.textContent.trim());
  });
  assert.deepEqual(pleins, ['Share to story']);
  assert.equal(await p.locator('[data-cmd-partage]').count(), 0, 'plus de ligne « Share the event »');
  assert.match(await p.textContent('[data-cmd-amis]'), /Coming with friends/);
  assert.deepEqual(p.errs, []);
});

test('Share to story : image 1080×1920 partagée avec le lien d’invitation', async () => {
  const p = await ouvrir();
  await p.click('[data-cmd-story-partage]');
  await p.waitForFunction(() => window.__partages.length === 1);
  const s = await p.evaluate(async () => { const x = window.__partages[0]; const bm = await createImageBitmap(x.f); return { ...x, f: null, w: bm.width, h: bm.height }; });
  assert.equal(s.files[0].type, 'image/png'); assert.equal(s.w, 1080); assert.equal(s.h, 1920);
  assert.match(s.text + s.url, /\/portimao\?i=k3v9q2ma/);
});

test('fenêtre de la carte : ouverte par la miniature, nom masquable, 5 couleurs, nouvelle photo, Échap ferme', async () => {
  const p = await ouvrir();
  await p.click('[data-cmd-story-mini]');
  const dlg = p.locator('dialog[data-cmd-story]');
  await p.waitForFunction(() => document.querySelector('dialog[data-cmd-story]').open);
  const img = () => p.evaluate(() => document.querySelector('dialog[data-cmd-story] canvas').toDataURL().length);
  await p.waitForFunction(() => document.querySelector('dialog[data-cmd-story] canvas').dataset.pret === '1');
  const a = await img();
  const sw = dlg.locator('[role=switch]');
  assert.equal(await sw.getAttribute('aria-checked'), 'true');
  await sw.click(); assert.equal(await sw.getAttribute('aria-checked'), 'false');
  await p.waitForFunction(() => document.querySelector('dialog[data-cmd-story] canvas').dataset.pret === '1');
  assert.notEqual(await img(), a, 'nom masqué → image différente');
  assert.equal(await dlg.locator('[data-couleur]').count(), 5);
  await dlg.locator('[data-couleur="#219c9a"]').click();
  assert.equal(await dlg.locator('[data-couleur="#219c9a"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await dlg.locator('[data-cmd-story-photo]').count(), 1);
  assert.equal(await dlg.locator('[data-cmd-story-partage]').count(), 1);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('dialog[data-cmd-story]').open);
  assert.deepEqual(p.errs, []);
});

test('invitation coupée : le talon garde la carte (Show you’re going) sans points ni lien', async () => {
  const p = await ouvrir({ invitation: null });
  await p.waitForSelector('[data-cmd-story-mini]');
  const t = await p.textContent('[data-cmd-talon]');
  assert.match(t, /Show you’re going/);
  assert.equal(await p.locator('.cmd-iv-pt').count(), 0); assert.equal(await p.locator('[data-cmd-invit-lien]').count(), 0);
});

test('carte coupée dans l’admin : talon d’invitation seul (Send my link) ; tout coupé : pas de talon', async () => {
  let p = await ouvrir({ carte: false });
  await p.waitForSelector('[data-cmd-invit]');
  assert.equal(await p.locator('[data-cmd-story-mini]').count(), 0);
  assert.match(await p.textContent('[data-cmd-invit]'), /Send my link/);
  p = await ouvrir({ carte: false, invitation: null });
  await p.waitForTimeout(300);
  assert.equal(await p.locator('[data-cmd-talon]:not([hidden])').count(), 0);
});

test('admin : interrupteur de la carte et galerie de photos dans la page', async () => {
  const { rendre, schema } = await import('../netlify/functions/lib/site/modeles/commande.mjs');
  const c = schema.find(x => x.cle === 'carte'), g = schema.find(x => x.cle === 'carte_photos');
  assert.equal(c.type, 'booleen'); assert.equal(c.defaut, true);
  assert.equal(g.type, 'liste'); assert.equal(g.champs[0].type, 'image');
  const ctx = { marque: { nom: 'Makena' } }, d = { type: 'merci', titre: 'Your tickets', carte_photos: [{ photo: '/images/a.jpg' }] };
  assert.match(rendre(d, ctx).corps, /data-cmd-carte="[^"]*\/images\/a\.jpg/);
  assert.doesNotMatch(rendre({ ...d, carte: false }, ctx).corps, /data-cmd-carte/);
});

for (const theme of ['light', 'dark']) test(`375 et 1280 px (${theme}) : pas de débordement, titres sur une ligne, cibles ≥ 44 px, texte ≥ 12 px`, async () => {
  for (const l of [375, 1280]) {
    const p = await ouvrir({ largeur: l, theme });
    await p.waitForSelector('[data-cmd-invit]');
    const r = await p.evaluate(() => {
      const z = document.querySelector('[data-cmd-ticket]');
      return { of: document.documentElement.scrollWidth > innerWidth,
        titres: [...document.querySelectorAll('main h2, .cmd-tk-n, .cmd-iv-t')].filter(h => h.offsetParent && h.getBoundingClientRect().height > (parseFloat(getComputedStyle(h).lineHeight) || 20) * 1.5).map(h => h.textContent),
        cibles: [...z.querySelectorAll('button')].filter(x => x.offsetParent).map(x => Math.round(Math.min(x.getBoundingClientRect().width, x.getBoundingClientRect().height))),
        petit: [...z.querySelectorAll('*')].filter(e => e.offsetParent && e.childElementCount === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.textContent) };
    });
    assert.equal(r.of, false, l + ' déborde'); assert.deepEqual(r.titres, [], l + ' titres sur 2 lignes');
    assert.ok(r.cibles.every(c => c >= 44), l + ' ' + r.cibles); assert.deepEqual(r.petit, []);
    assert.deepEqual(p.errs, []);
  }
});
