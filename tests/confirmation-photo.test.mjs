// Carte « I'm going » avec la photo du client : choisie dans sa galerie, dessinée dans le navigateur, jamais envoyée.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium, horsLigne } from './aide.mjs';

const COMMANDE = { order: { id: 'cs_1', customerName: 'Keisha Brown', customerEmail: 'k@mail.com', quantity: 1, emailDelivery: { sent: true }, itemsPurchased: [{ ticketId: 'pw-welcome', name: 'Welcome Party', date: '2027-06-05', quantity: 1 }], invitation: { code: 'k3v9q2ma', seuil: 4, faites: 1 } },
  tickets: [{ eventName: 'Welcome Party', eventDate: 'Sat 5 Jun 2027', eventTime: '10 PM – 4 AM', eventLocation: 'Portimão', holderName: 'Keisha B', qrCode: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', code: 'MK-0', status: 'Valid' }] };
let srv, b;
before(async () => { srv = await serveur(); b = await chromium.launch(); });
after(async () => { await b.close(); srv.close(); });

async function ouvrir({ largeur = 375, hauteur = 812, theme = 'light', nom = 'Keisha Brown', coupe = false, partage = 'ok', ua, tactile = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: largeur, height: hauteur }, acceptDownloads: true, hasTouch: tactile, ...(ua ? { userAgent: ua } : {}) }); await horsLigne(ctx);
  await ctx.addInitScript(([t, mode]) => {
    localStorage.setItem('makena-theme', t); window.__partages = []; window.__envois = [];
    if (mode === 'absent') { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }); return; }
    navigator.canShare = () => { if (mode === 'canshare-casse') throw new TypeError('non'); return true; };
    navigator.share = async d => { window.__partages.push(d.files?.[0]); if (mode === 'lent') await new Promise(r => setTimeout(r, 400)); if (mode === 'refus') throw new DOMException('x', 'NotAllowedError'); if (mode === 'annule') throw new DOMException('x', 'AbortError'); };
  }, [theme, partage]);
  const p = await ctx.newPage(); p.errs = []; p.posts = []; p.on('pageerror', e => p.errs.push(e.message));
  p.on('request', r => { if (r.method() !== 'GET') p.posts.push(r.url()); });
  await p.route('**/.netlify/functions/get-checkout-session*', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...COMMANDE, order: { ...COMMANDE.order, customerName: nom } }) }));
  await p.route('**/.netlify/functions/offres*', r => r.fulfill({ contentType: 'application/json', body: '{"soirees":[],"passes":[]}' }));
  await p.route('**/.netlify/functions/ticket-availability*', r => r.fulfill({ contentType: 'application/json', body: '{"events":[]}' }));
  if (coupe) await p.route('**/checkout-success*', async r => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(' data-cmd-carte-perso', '') }); });
  await p.goto(srv.url + '/checkout-success?session_id=cs_1');
  await p.waitForSelector('[data-cmd-story-mini]');
  await pret(p, '[data-cmd-story-mini] canvas');
  return p;
}
const DLG = 'dialog[data-cmd-story]', TOILE = DLG + ' canvas';
const pret = (p, s = TOILE) => p.waitForFunction(q => document.querySelector(q)?.dataset.pret === '1', s);
/* photo de couleurs connues : quatre quarts (rouge, vert / bleu, jaune) */
const photo = (p, w, h, type = 'image/jpeg', quarts = ['#f00', '#0f0', '#00f', '#ff0']) => p.evaluate(async ([w, h, type, q]) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  q.forEach((k, i) => { x.fillStyle = k; x.fillRect(i % 2 ? Math.floor(w / 2) : 0, i > 1 ? Math.floor(h / 2) : 0, Math.ceil(w / 2), Math.ceil(h / 2)); });
  const u = c.toDataURL(type, .95); return u.slice(u.indexOf(',') + 1);
}, [w, h, type, quarts]).then(s => ({ name: 'moi.jpg', mimeType: type, buffer: Buffer.from(s, 'base64') }));
async function choisir(p, f, bouton = '[data-cmd-talon] [data-cmd-story-ajouter]') {
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(bouton)]); await fc.setFiles(f);
}
const pixel = (p, x, y, s = TOILE) => p.evaluate(([s, x, y]) => [...document.querySelector(s).getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3), [s, x, y]);
const attendreOuverte = p => p.waitForFunction(s => document.querySelector(s)?.open, DLG);

test('Add my photo : la galerie s’ouvre, la photo remplit la carte, la carte dit I’m going, rien n’est envoyé', async () => {
  const p = await ouvrir();
  assert.match(await p.textContent('[data-cmd-talon]'), /Add my photo/);
  assert.match(await p.textContent('[data-cmd-talon]'), /Your photo stays on your phone/);
  assert.equal(await p.getAttribute('[data-cmd-talon] input[type=file]', 'accept'), 'image/*');
  await choisir(p, await photo(p, 900, 1200));
  await attendreOuverte(p); await pret(p);
  const g = await pixel(p, 300, 900), d = await pixel(p, 800, 900);
  assert.ok(g[0] > 150 && g[1] < 60, 'moitié gauche rouge ' + g); assert.ok(d[1] > 150 && d[0] < 60, 'moitié droite verte ' + d);
  assert.equal(await p.getAttribute('[data-cmd-story-nom]', 'aria-checked'), 'false');
  assert.match(await p.textContent(DLG), /Change my photo/);
  await p.click(DLG + ' [data-cmd-story-partage]');
  await p.waitForFunction(() => window.__partages.length === 1);
  const px = await p.evaluate(async () => { const bm = await createImageBitmap(window.__partages[0]); const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const x = c.getContext('2d'); x.drawImage(bm, 0, 0); return [bm.width, bm.height, ...x.getImageData(300, 900, 1, 1).data]; });
  assert.deepEqual(px.slice(0, 2), [1080, 1920]); assert.ok(px[2] > 150 && px[3] < 60, 'l’image partagée porte la photo');
  assert.deepEqual(p.posts.filter(u => !/passages|availability/.test(u)), [], 'aucun envoi'); assert.deepEqual(p.errs, []);
});

test('photo déplacée au doigt, agrandie au curseur, déplacée au clavier ; jamais de vide au bord', async () => {
  const p = await ouvrir();
  await choisir(p, await photo(p, 2000, 1000)); await attendreOuverte(p); await pret(p);
  await p.waitForTimeout(450);
  assert.ok((await pixel(p, 300, 900))[0] > 150, 'centrée : rouge à gauche');
  const r = await p.locator(TOILE).boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.mouse.move(r.x + r.width / 2 - 600, r.y + r.height / 2, { steps: 5 }); await p.mouse.up(); await pret(p);
  assert.ok((await pixel(p, 60, 900))[1] > 150, 'tirée à gauche : tout vert, sans vide');
  await p.focus(TOILE); for (let i = 0; i < 40; i++) await p.keyboard.press('ArrowRight'); await pret(p);
  assert.ok((await pixel(p, 1000, 900))[0] > 150, 'flèche droite : la photo va à droite');
  const z = p.locator(DLG + ' [data-cmd-story-zoom]'); await z.fill('3'); await pret(p);
  assert.equal(await z.inputValue(), '3'); assert.deepEqual(p.errs, []);
});

test('photo du site : la touche New photo retire la mienne et remet le prénom', async () => {
  const p = await ouvrir();
  await choisir(p, await photo(p, 900, 1200)); await attendreOuverte(p); await pret(p);
  await p.click(DLG + ' [data-cmd-story-photo]'); await pret(p);
  assert.equal(await p.getAttribute('[data-cmd-story-nom]', 'aria-checked'), 'true');
  assert.equal(await p.locator(DLG + ' [data-cmd-story-zoom]').isVisible(), false);
  assert.match(await p.textContent(DLG), /Add my photo/);
});

test('fichier illisible : message clair, l’ancienne carte reste, on peut reprendre', async () => {
  const p = await ouvrir();
  for (const f of [{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('pas une image') }, { name: 'vide.png', mimeType: 'image/png', buffer: Buffer.alloc(0) }, { name: 'film.mp4', mimeType: 'video/mp4', buffer: Buffer.from('0000ftyp') }]) {
    await choisir(p, f);
    await p.waitForFunction(() => /can’t open this photo/i.test(document.querySelector('[data-cmd-invit-etat]').textContent));
    assert.equal(await p.locator('[data-cmd-talon] [data-cmd-story-ajouter]').isEnabled(), true);
  }
  await choisir(p, await photo(p, 50, 70)); await attendreOuverte(p); await pret(p);
  assert.equal(await p.textContent('[data-cmd-invit-etat]'), '');
  assert.deepEqual(p.errs, []);
});

test('partage : pas de double envoi, refus ou absence → image enregistrée, annulation → rien', async () => {
  let p = await ouvrir({ partage: 'lent' });
  await p.evaluate(() => { const x = document.querySelector('[data-cmd-story-partage]'); x.click(); x.click(); x.click(); });
  await p.waitForTimeout(700); assert.equal(await p.evaluate(() => window.__partages.length), 1);
  for (const partage of ['refus', 'absent', 'canshare-casse']) {
    p = await ouvrir({ partage });
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-cmd-story-partage]')]);
    assert.equal(dl.suggestedFilename(), 'makena-im-going.png'); assert.deepEqual(p.errs, [], partage);
  }
  p = await ouvrir({ partage: 'annule' }); let dl = 0; p.on('download', () => dl++);
  await p.click('[data-cmd-story-partage]'); await p.waitForTimeout(300); assert.equal(dl, 0);
});

test('navigateur d’Instagram ou TikTok sans partage : l’image s’affiche, à garder en appuyant dessus', async () => {
  const p = await ouvrir({ partage: 'absent', ua: 'Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36 Instagram 350.0.0.0' });
  await p.click('[data-cmd-story-partage]'); await attendreOuverte(p);
  await p.waitForSelector(DLG + ' img[data-cmd-story-image]');
  assert.match(await p.textContent(DLG), /Press and hold/i);
  assert.deepEqual(p.errs, []);
});

test('interrupteur de l’Admin : coupé, plus de bouton photo ; la carte reste', async () => {
  const { rendre, schema } = await import('../netlify/functions/lib/site/modeles/commande.mjs');
  const c = schema.find(x => x.cle === 'carte_perso'); assert.equal(c.type, 'booleen'); assert.equal(c.defaut, true);
  const ctx = { marque: { nom: 'Makena' } }, d = { type: 'merci', titre: 'Your tickets' };
  assert.match(rendre(d, ctx).corps, / data-cmd-carte-perso/);
  assert.doesNotMatch(rendre({ ...d, carte_perso: false }, ctx).corps, /data-cmd-carte-perso/);
  assert.doesNotMatch(rendre({ ...d, carte: false }, ctx).corps, /data-cmd-carte-perso/);
  const p = await ouvrir({ coupe: true });
  await p.click('[data-cmd-story-mini]'); await attendreOuverte(p);
  assert.equal(await p.locator('[data-cmd-story-ajouter]').count(), 0); assert.equal(await p.locator('input[type=file]').count(), 0);
});

test('fenêtre avec photo : tout tient, cibles ≥ 44 px, deux thèmes, petits et grands écrans', async () => {
  for (const [largeur, hauteur, theme] of [[320, 568, 'light'], [375, 667, 'dark'], [390, 844, 'dark'], [844, 390, 'light'], [1280, 800, 'light']]) {
    const p = await ouvrir({ largeur, hauteur, theme });
    await choisir(p, await photo(p, 900, 1200)); await attendreOuverte(p); await pret(p); await p.waitForTimeout(450);
    if (process.env.MK_VUES) { await p.screenshot({ path: `${process.env.MK_VUES}/photo-${largeur}-${theme}.png` }); }
    const r = await p.evaluate(s => { const z = document.querySelector(s), i = z.querySelector('.cmd-dlg-s');
      return { large: i.scrollWidth > i.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth, toile: z.querySelector('canvas').getBoundingClientRect().width,
        cibles: [...z.querySelectorAll('button,input[type=range]')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect()).filter(q => Math.min(q.width, q.height) < 43.5).length,
        coupes: [...z.querySelectorAll('button')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent) }; }, DLG);
    assert.equal(r.large, false, largeur + ' déborde'); assert.equal(r.cibles, 0, largeur + ' cibles'); assert.deepEqual(r.coupes, [], largeur + ' textes'); assert.ok(r.toile >= 150, largeur + ' aperçu ' + r.toile);
    const q = await p.locator(DLG + ' [data-cmd-story-partage]').boundingBox(); assert.ok(q.y >= 0 && q.y + q.height <= hauteur, largeur + ' bouton de partage à l’écran sans défiler');
    await p.context().close();
  }
});

test('téléphone qui ne répond pas à la copie du lien : le partage suivant part quand même', async () => {
  const p = await ouvrir({ partage: 'refus' });
  await p.evaluate(() => { navigator.clipboard.writeText = () => new Promise(() => {}); });
  for (let i = 1; i <= 2; i++) { await Promise.all([p.waitForEvent('download'), p.click('[data-cmd-story-partage]')]); assert.equal(await p.evaluate(() => window.__partages.length), i); }
});

test('couleur changée puis partage aussitôt : c’est la nouvelle carte qui part, jamais l’ancienne', async () => {
  const p = await ouvrir();
  await choisir(p, await photo(p, 900, 1200)); await attendreOuverte(p); await pret(p);
  await p.evaluate(s => { document.querySelector(s + ' [data-couleur="#219c9a"]').click(); document.querySelector(s + ' [data-cmd-story-partage]').click(); }, DLG);
  await p.waitForFunction(() => window.__partages.length === 1);
  const [r, v] = await p.evaluate(async () => { const bm = await createImageBitmap(window.__partages[0]), c = document.createElement('canvas'); c.width = 20; c.height = 20; const x = c.getContext('2d'); x.drawImage(bm, 0, 900, 20, 20, 0, 0, 20, 20); return x.getImageData(5, 5, 1, 1).data; }).then(d => [d[0], d[1]]);
  assert.ok(r < 70 && v > 130, `bord ${r},${v}`);
});

test('fenêtre rouverte pendant qu’elle se ferme : elle revient ; nom vide ou très long : la carte reste juste', async () => {
  const p = await ouvrir({ nom: 'W'.repeat(200) });
  await p.click('[data-cmd-story-mini]'); await attendreOuverte(p); await pret(p);
  await p.evaluate(s => { document.querySelector(s + ' [data-cmd-story-fermer]').click(); document.querySelector('[data-cmd-story-mini]').click(); }, DLG);
  await p.waitForTimeout(700); assert.equal(await p.evaluate(s => document.querySelector(s).open, DLG), true);
  const dessin = async nom => { const q = await ouvrir({ nom }); return q.evaluate(() => { const c = document.querySelector('[data-cmd-story-mini] canvas'), x = c.getContext('2d'); return [...x.getImageData(80, 1420, 900, 200).data].filter((v, i) => i % 4 < 3 && v > 240).length; }); };
  assert.ok(await dessin('   ') > 1000, 'sans nom : I’m going, écrit en grand'); assert.deepEqual(p.errs, []);
});
