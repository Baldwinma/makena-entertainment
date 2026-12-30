/* Carte « I'm going » (maquette A4 « deux cases ») dessinée sur un canvas 1080×1920 :
   couverture 3:1, photo de la galerie avec l'event en haut et le prénom en bas, pointillé à encoches,
   talon crème (logo | @makena_entertainment + makenaevents.com). Une seule image sert à l'aperçu et au partage. */
(() => {
 const L = 1080, H = 1920, S = 4; /* maquette 270×480, ×4 */
 const NOIR = '#151515', CREME = '#FBF7EF';
 const DSP = "'Unbounded Titres', system-ui, sans-serif", TXT = "'DM Sans', system-ui, sans-serif";
 const COULEURS = ['#219c9a', '#e02c69', '#f58423', '#FBF7EF', '#151515'];
 const texteSur = c => (['#FBF7EF', '#f58423'].includes(c) ? NOIR : CREME);
 const cache = new Map();
 const charger = src => {
  if (!src) return Promise.resolve(null);
  if (!cache.has(src)) cache.set(src, new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => { cache.delete(src); ok(null); }; i.src = src; }));
  return cache.get(src);
 };
 const arrondi = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
 /* image « object-fit: cover » avec point focal vertical */
 const couvrir = (c, img, x, y, w, h, fy = 0.5) => {
  const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k;
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) * fy, sw, sh, x, y, w, h);
 };
 /* zone de la photo dans la carte (mêmes mesures que dessiner) */
 const ZONE = { w: L - 20 * S, h: H - 20 * S - 58 * S - 2 * S - Math.round((L - 20 * S) / 3) };
 const borner = (v, a, b) => Math.min(b, Math.max(a, v));
 /* cadre de la photo du client : centre (cx, cy, de 0 à 1) et agrandissement z ; la photo couvre toujours toute la zone */
 const cadrer = (img, c, dx = 0, dy = 0, z = c.z) => {
  const zz = borner(Number(z) || 1, 1, 3), k = Math.max(ZONE.w / img.width, ZONE.h / img.height) * zz;
  const mx = ZONE.w / k / img.width / 2, my = ZONE.h / k / img.height / 2;
  return { z: zz, cx: borner(c.cx - dx / k / img.width, Math.min(mx, .5), Math.max(1 - mx, .5)), cy: borner(c.cy - dy / k / img.height, Math.min(my, .5), Math.max(1 - my, .5)) };
 };
 const poser = (c, img, cadre, x, y) => {
  const q = cadrer(img, cadre), k = Math.max(ZONE.w / img.width, ZONE.h / img.height) * q.z, sw = ZONE.w / k, sh = ZONE.h / k;
  c.drawImage(img, borner(q.cx * img.width - sw / 2, 0, Math.max(0, img.width - sw)), borner(q.cy * img.height - sh / 2, 0, Math.max(0, img.height - sh)), sw, sh, x, y, ZONE.w, ZONE.h);
 };
 /* Photo de la galerie : lue et réduite dans le navigateur (jamais envoyée). Rend un canvas, ou une erreur si le fichier est illisible. */
 const MAX_OCTETS = 60e6, MAX_PIXELS = 6e6, DELAI = 20000;
 const lirePhoto = f => new Promise((ok, ko) => {
  if (!f || !f.size || f.size > MAX_OCTETS || /^(video|audio|text)\//.test(f.type || '')) { ko(new Error('fichier')); return; }
  const u = URL.createObjectURL(f), i = new Image();
  const fin = (g, v) => { clearTimeout(m); i.onload = i.onerror = null; URL.revokeObjectURL(u); g(v); };
  const m = setTimeout(() => fin(ko, new Error('trop long')), DELAI);
  i.onerror = () => fin(ko, new Error('illisible'));
  i.onload = () => {
   try {
    const w = i.naturalWidth, h = i.naturalHeight; if (!w || !h) throw new Error('sans taille');
    const k = Math.min(1, 2 * Math.max(ZONE.w / w, ZONE.h / h), Math.sqrt(MAX_PIXELS / w / h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height);
    x.getImageData(0, 0, 1, 1); /* image protégée : erreur ici plutôt qu'au partage */
    fin(ok, c);
   } catch (e) { fin(ko, e); }
  };
  i.src = u;
 });
 /* doigt ou souris : un doigt déplace, deux doigts agrandissent ; flèches et + / − au clavier */
 const gestes = (canvas, { lire, ecrire, fin }) => {
  const pts = new Map(); let bouge = false;
  const etat = () => { const l = [...pts.values()].slice(0, 2), n = l.length; return { x: l.reduce((a, p) => a + p.x, 0) / n, y: l.reduce((a, p) => a + p.y, 0) / n, d: n > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0 }; };
  canvas.addEventListener('pointerdown', ev => { if (!lire() || (ev.pointerType === 'mouse' && ev.button)) return; pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* pointeur déjà parti */ } });
  canvas.addEventListener('pointermove', ev => {
   const v = lire(); if (!v || !pts.has(ev.pointerId)) return;
   const a = etat(); pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); const b = etat(), f = L / (canvas.getBoundingClientRect().width || L);
   bouge = true; ecrire(cadrer(v.img, v.cadre, (b.x - a.x) * f, (b.y - a.y) * f, a.d > 10 && b.d > 10 ? v.cadre.z * b.d / a.d : v.cadre.z));
  });
  const lacher = ev => { if (pts.delete(ev.pointerId) && !pts.size && bouge) { bouge = false; fin(); } };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, lacher);
  canvas.addEventListener('keydown', ev => {
   const v = lire(), P = 60, q = { ArrowLeft: [-P, 0], ArrowRight: [P, 0], ArrowUp: [0, -P], ArrowDown: [0, P], '+': [0, 0, .2], '=': [0, 0, .2], '-': [0, 0, -.2] }[ev.key];
   if (!v || !q || ev.ctrlKey || ev.metaKey || ev.altKey) return;
   ev.preventDefault(); ecrire(cadrer(v.img, v.cadre, q[0], q[1], v.cadre.z + (q[2] || 0))); fin();
  });
 };
 /* texte encore trop long à la plus petite taille : coupé avec … (par lettres entières, emojis compris) */
 const couper = (c, txt, max) => { if (c.measureText(txt).width <= max) return txt; const l = [...txt]; while (l.length > 1 && c.measureText(l.join('') + '…').width > max) l.pop(); return l.join('') + '…'; };
 const ajuster = (c, txt, max, taille, poids, police) => { let t = taille; do { c.font = `${poids} ${t}px ${police}`; if (c.measureText(txt).width <= max) break; t -= 4; } while (t > 24); return t; };
 const lignes = (c, txt, max) => { const mots = String(txt).split(' '), out = []; let l = ''; for (const m of mots) { const e = l ? l + ' ' + m : m; if (c.measureText(e).width > max && l) { out.push(l); l = m; } else l = e; } if (l) out.push(l); return out; };

 /* deux dessins demandés de suite sur la même toile : seul le dernier est peint */
 const tours = new WeakMap();
 async function dessiner(canvas, d) {
  const tour = (tours.get(canvas) || 0) + 1; tours.set(canvas, tour);
  try { await Promise.all([document.fonts.load(`700 60px ${DSP}`), document.fonts.load(`700 40px ${TXT}`)]); } catch (e) { /* police système */ }
  const [cv, ph, lg] = await Promise.all([charger(d.couverture), d.perso || charger(d.photo), charger(d.logo)]);
  if (tours.get(canvas) !== tour) return canvas;
  canvas.width = L; canvas.height = H;
  const c = canvas.getContext('2d');
  const k = COULEURS.includes(d.couleur) ? d.couleur : COULEURS[1];
  c.fillStyle = k; c.fillRect(0, 0, L, H);
  const x0 = 10 * S, y0 = 10 * S, w = L - 20 * S, h = H - 20 * S;
  c.save(); arrondi(c, x0, y0, w, h, 12 * S); c.clip();
  c.fillStyle = NOIR; c.fillRect(x0, y0, w, h);
  /* couverture 3:1 */
  const hc = Math.round(w / 3);
  if (cv) couvrir(c, cv, x0, y0, w, hc); else if (lg) { const t = Math.min((hc - 40 * S / 2) / lg.height, w * 0.6 / lg.width); c.fillStyle = CREME; c.fillRect(x0, y0, w, hc); c.drawImage(lg, x0 + (w - lg.width * t) / 2, y0 + (hc - lg.height * t) / 2, lg.width * t, lg.height * t); }
  /* talon : 58 de haut sur la maquette */
  const ht = 58 * S, yt = y0 + h - ht, yh = y0 + hc, hh = yt - 2 * S - yh;
  if (d.perso) poser(c, ph, d.cadre, x0, yh); else if (ph) couvrir(c, ph, x0, yh, w, hh, 0.78); else { c.fillStyle = '#2a2420'; c.fillRect(x0, yh, w, hh); }
  const g = c.createLinearGradient(0, yh, 0, yh + hh);
  g.addColorStop(0, 'rgba(0,0,0,.78)'); g.addColorStop(0.26, 'rgba(0,0,0,.35)'); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.82)');
  c.fillStyle = g; c.fillRect(x0, yh, w, hh);
  /* event en haut de la photo */
  const mx = x0 + 12 * S, mw = w - 24 * S;
  c.fillStyle = CREME; c.textBaseline = 'top';
  const tEv = ajuster(c, String(d.event || '').toUpperCase(), mw, 16 * S, 700, DSP);
  c.fillText(couper(c, String(d.event || '').toUpperCase(), mw), mx, yh + 10 * S);
  c.font = `500 ${11 * S}px ${TXT}`; c.globalAlpha = 0.9;
  lignes(c, d.infos || '', mw).slice(0, 2).forEach((l, i) => c.fillText(couper(c, l, mw), mx, yh + 10 * S + tEv * 1.15 + i * 15 * S));
  c.globalAlpha = 1;
  /* nom en bas : étiquette de la couleur choisie, penchée, puis IS GOING (ou I'M GOING) */
  const bas = yt - 2 * S - 12 * S;
  const prenom = d.nom ? String(d.prenom || '').trim() : '';
  const fin = String(prenom ? d.suite : d.seul).toUpperCase();
  const tGo = ajuster(c, fin, mw, 50 * S, 700, DSP);
  c.fillStyle = CREME; c.textBaseline = 'alphabetic';
  c.fillText(fin, mx, bas - tGo * 0.12);
  if (prenom) {
   const N = prenom.toUpperCase(), tN = ajuster(c, N, mw - 20 * S, 40 * S, 700, DSP), n = couper(c, N, mw - 20 * S), lw = c.measureText(n).width;
   const ey = bas - tGo * 0.88 - 4 * S, eh = tN * 0.95;
   c.save(); c.translate(mx, ey); c.rotate(-3 * Math.PI / 180);
   arrondi(c, -2 * S, -eh - 2 * S, lw + 20 * S, eh + 4 * S, 7 * S); c.fillStyle = NOIR; c.fill();
   arrondi(c, 0, -eh, lw + 16 * S, eh, 6 * S); c.fillStyle = k; c.fill();
   c.fillStyle = texteSur(k); c.fillText(n, 8 * S, -tN * 0.14); c.restore();
  }
  /* pointillé à encoches */
  const yc = yt - S;
  c.strokeStyle = 'rgba(251,247,239,.55)'; c.lineWidth = 2 * S; c.setLineDash([6 * S, 4 * S]);
  c.beginPath(); c.moveTo(x0, yc); c.lineTo(x0 + w, yc); c.stroke(); c.setLineDash([]);
  /* talon crème deux cases */
  c.fillStyle = CREME; c.fillRect(x0, yt, w, ht);
  const cl = 66 * S;
  if (lg) { const t = 46 * S, k2 = Math.min(t / lg.width, t / lg.height); c.drawImage(lg, x0 + (cl - lg.width * k2) / 2, yt + (ht - lg.height * k2) / 2, lg.width * k2, lg.height * k2); }
  c.strokeStyle = 'rgba(21,21,21,.25)'; c.setLineDash([6 * S, 4 * S]); c.beginPath(); c.moveTo(x0 + cl, yt); c.lineTo(x0 + cl, yt + ht); c.stroke(); c.setLineDash([]);
  const tx = x0 + cl + 12 * S, by = yt + ht - 9 * S;
  c.fillStyle = NOIR; c.globalAlpha = 0.7; c.font = `700 ${10 * S}px ${DSP}`; c.fillText('makenaevents.com', tx, by);
  c.globalAlpha = 1; c.font = `700 ${11 * S}px ${TXT}`;
  const iy = by - 14 * S, is = 13 * S;
  c.lineWidth = is * 0.09; c.strokeStyle = NOIR;
  arrondi(c, tx + is * 0.125, iy - is * 0.875, is * 0.75, is * 0.75, is * 0.21); c.stroke();
  c.beginPath(); c.arc(tx + is / 2, iy - is / 2, is * 0.17, 0, 7); c.stroke();
  c.beginPath(); c.arc(tx + is * 0.73, iy - is * 0.73, is * 0.04, 0, 7); c.fillStyle = NOIR; c.fill();
  c.fillText('@makena_entertainment', tx + is + 4 * S, iy - S);
  c.restore();
  /* encoches de la couleur du fond, par-dessus la découpe */
  c.fillStyle = k;
  for (const ex of [x0, x0 + w]) { c.beginPath(); c.arc(ex, yc, 10 * S, 0, 7); c.fill(); }
  return canvas;
 }

 /* avec la photo du client : JPEG, bien plus rapide à préparer et plus léger à envoyer que le PNG */
 const fichier = (canvas, photo) => new Promise((ok, ko) => { const t = photo ? 'jpeg' : 'png'; canvas.toBlob(b => (b ? ok(new File([b], `makena-im-going.${photo ? 'jpg' : 'png'}`, { type: `image/${t}` })) : ko(new Error('image'))), `image/${t}`, 0.94); });
 window.MKStory = { dessiner, fichier, lirePhoto, cadrer, gestes, COULEURS, L, H };
})();
