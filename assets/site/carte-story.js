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
  if (!cache.has(src)) cache.set(src, new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
  return cache.get(src);
 };
 const arrondi = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
 /* image « object-fit: cover » avec point focal vertical */
 const couvrir = (c, img, x, y, w, h, fy = 0.5) => {
  const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k;
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) * fy, sw, sh, x, y, w, h);
 };
 const ajuster = (c, txt, max, taille, poids, police) => { let t = taille; do { c.font = `${poids} ${t}px ${police}`; if (c.measureText(txt).width <= max) break; t -= 4; } while (t > 24); return t; };
 const lignes = (c, txt, max) => { const mots = String(txt).split(' '), out = []; let l = ''; for (const m of mots) { const e = l ? l + ' ' + m : m; if (c.measureText(e).width > max && l) { out.push(l); l = m; } else l = e; } if (l) out.push(l); return out; };

 async function dessiner(canvas, d) {
  canvas.width = L; canvas.height = H;
  const c = canvas.getContext('2d');
  try { await Promise.all([document.fonts.load(`700 60px ${DSP}`), document.fonts.load(`700 40px ${TXT}`)]); } catch (e) { /* police système */ }
  const [cv, ph, lg] = await Promise.all([charger(d.couverture), charger(d.photo), charger(d.logo)]);
  const k = COULEURS.includes(d.couleur) ? d.couleur : COULEURS[1];
  c.fillStyle = k; c.fillRect(0, 0, L, H);
  const x0 = 10 * S, y0 = 10 * S, w = L - 20 * S, h = H - 20 * S;
  c.save(); arrondi(c, x0, y0, w, h, 12 * S); c.clip();
  c.fillStyle = NOIR; c.fillRect(x0, y0, w, h);
  /* couverture 3:1 */
  const hc = Math.round(w / 3);
  if (cv) couvrir(c, cv, x0, y0, w, hc); else { c.fillStyle = k; c.fillRect(x0, y0, w, hc); }
  /* talon : 58 de haut sur la maquette */
  const ht = 58 * S, yt = y0 + h - ht, yh = y0 + hc, hh = yt - 2 * S - yh;
  if (ph) couvrir(c, ph, x0, yh, w, hh, 0.78); else { c.fillStyle = '#2a2420'; c.fillRect(x0, yh, w, hh); }
  const g = c.createLinearGradient(0, yh, 0, yh + hh);
  g.addColorStop(0, 'rgba(0,0,0,.78)'); g.addColorStop(0.26, 'rgba(0,0,0,.35)'); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.82)');
  c.fillStyle = g; c.fillRect(x0, yh, w, hh);
  /* event en haut de la photo */
  const mx = x0 + 12 * S, mw = w - 24 * S;
  c.fillStyle = CREME; c.textBaseline = 'top';
  const tEv = ajuster(c, String(d.event || '').toUpperCase(), mw, 16 * S, 700, DSP);
  c.fillText(String(d.event || '').toUpperCase(), mx, yh + 10 * S);
  c.font = `500 ${11 * S}px ${TXT}`; c.globalAlpha = 0.9;
  lignes(c, d.infos || '', mw).slice(0, 2).forEach((l, i) => c.fillText(l, mx, yh + 10 * S + tEv * 1.15 + i * 15 * S));
  c.globalAlpha = 1;
  /* nom en bas : étiquette de la couleur choisie, penchée, puis IS GOING (ou I'M GOING) */
  const bas = yt - 2 * S - 12 * S;
  const fin = String(d.nom ? d.suite : d.seul).toUpperCase();
  const tGo = ajuster(c, fin, mw, 50 * S, 700, DSP);
  c.fillStyle = CREME; c.textBaseline = 'alphabetic';
  c.fillText(fin, mx, bas - tGo * 0.12);
  if (d.nom && d.prenom) {
   const n = String(d.prenom).toUpperCase();
   const tN = ajuster(c, n, mw - 16 * S, 40 * S, 700, DSP), lw = c.measureText(n).width;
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

 const fichier = canvas => new Promise((ok, ko) => canvas.toBlob(b => (b ? ok(new File([b], 'makena-im-going.png', { type: 'image/png' })) : ko(new Error('image'))), 'image/png'));
 window.MKStory = { dessiner, fichier, COULEURS, L, H };
})();
