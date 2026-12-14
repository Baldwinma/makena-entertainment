// Médias : une vidéo envoyée perd sa piste son (réencodée en WebM muet, réduite) ; une vidéo trop longue est refusée.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serveur, chromium } from './aide.mjs';

let srv, b, p;
before(async () => { srv = await serveur(); b = await chromium.launch(); p = await b.newPage(); await p.goto(srv.url + '/admin'); });
after(async () => { await b.close(); srv.close(); });

/* fabrique dans la page une petite vidéo WebM AVEC son (image animée + bip), comme un fichier choisi par l'utilisateur */
const fabriquer = (secondes = 1) => p.evaluate(async s => {
  const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 });
  const g = c.getContext('2d');
  const ac = new AudioContext(), o = ac.createOscillator(), dest = ac.createMediaStreamDestination();
  o.connect(dest); o.start();
  const flux = new MediaStream([...c.captureStream(25).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(flux, { mimeType: 'video/webm;codecs=vp8,opus' }), bouts = [];
  rec.ondataavailable = e => bouts.push(e.data);
  let i = 0; const t = setInterval(() => { g.fillStyle = `hsl(${(i += 20) % 360} 80% 50%)`; g.fillRect(0, 0, 320, 180); }, 40);
  rec.start(); await new Promise(r => setTimeout(r, s * 1000)); rec.stop();
  await new Promise(r => (rec.onstop = r)); clearInterval(t); o.stop(); ac.close();
  window.__entree = new File(bouts, 'fete.webm', { type: 'video/webm' });
  return window.__entree.size;
}, secondes);

const contientOpus = () => `async blob => { const o = new Uint8Array(await blob.arrayBuffer()); const s = 'A_OPUS'; outer: for (let i = 0; i < o.length - 6; i++) { for (let j = 0; j < 6; j++) if (o[i + j] !== s.charCodeAt(j)) continue outer; return true; } return false; }`;

test('vidéo envoyée : la piste son est retirée, le fichier reste une vidéo WebM', async () => {
  assert.ok(await fabriquer(1) > 0);
  const r = await p.evaluate(async code => {
    const opus = eval(code);
    const { sansSon } = await import('/assets/admin/video.js');
    const sortie = await sansSon(window.__entree);
    return { avant: await opus(window.__entree), apres: await opus(sortie), type: sortie.type, taille: sortie.size };
  }, contientOpus());
  assert.equal(r.avant, true, 'la vidéo de départ a bien du son');
  assert.equal(r.apres, false, 'plus de son après traitement');
  assert.match(r.type, /^video\/webm/);
  assert.ok(r.taille > 0 && r.taille <= 4 * 1024 * 1024);
});

test('vidéo trop longue : refusée avant tout traitement', async () => {
  const r = await p.evaluate(async () => {
    const { sansSon } = await import('/assets/admin/video.js');
    try { await sansSon(window.__entree, { dureeMax: 0.2 }); return 'accepte'; } catch (e) { return e.message; }
  });
  assert.equal(r, 'longue');
});

test('écran Médias : une vidéo choisie part sans son, en WebM', async () => {
  const { ouvrirAdmin } = await import('./aide-admin.mjs');
  const envois = [];
  const route = async r => {
    const q = r.request();
    if (q.method() === 'GET') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ espace: true, images: [{ url: 'https://sb.test/x/a.webp', nom: 'a.webp', date: '2026-12-10' }] }) });
    const corps = q.postDataBuffer() || Buffer.alloc(0);
    envois.push({ type: q.headers()['content-type'], opus: corps.includes(Buffer.from('A_OPUS')), taille: corps.length });
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, url: 'https://sb.test/x/v.webm' }) });
  };
  const a = await ouvrirAdmin(b, srv, { routes: { '**/.netlify/functions/admin-images*': route, 'https://sb.test/**': r => r.fulfill({ status: 200, body: '' }) } });
  await a.goto(srv.url + '/admin#/images');
  await a.waitForSelector('[data-images-ecran] [data-tuile]');
  assert.match(await a.textContent('h1'), /Médias/);
  await a.evaluate(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 160, height: 90 }), g = c.getContext('2d');
    const ac = new AudioContext(), o = ac.createOscillator(), d = ac.createMediaStreamDestination(); o.connect(d); o.start();
    const rec = new MediaRecorder(new MediaStream([...c.captureStream(25).getVideoTracks(), ...d.stream.getAudioTracks()]), { mimeType: 'video/webm;codecs=vp8,opus' }), bouts = [];
    rec.ondataavailable = e => bouts.push(e.data);
    let i = 0; const t = setInterval(() => { g.fillStyle = `hsl(${(i += 30) % 360} 80% 50%)`; g.fillRect(0, 0, 160, 90); }, 40);
    rec.start(); await new Promise(r => setTimeout(r, 800)); rec.stop(); await new Promise(r => (rec.onstop = r)); clearInterval(t); o.stop();
    const dt = new DataTransfer(); dt.items.add(new File(bouts, 'soiree.webm', { type: 'video/webm' }));
    const inp = document.querySelector('#ad-imgs-fichiers'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await a.click('[data-images-ecran] form button[type="submit"]');
  await a.waitForFunction(() => /fichier\(s\) envoyé|Non envoyé/.test(document.querySelector("[data-images-ecran]").textContent), null, { timeout: 20000 });
  assert.equal(envois.length, 1);
  assert.match(envois[0].type, /^video\/webm/);
  assert.equal(envois[0].opus, false, 'aucune piste son envoyée');
  assert.deepEqual(a.errs, []);
});
