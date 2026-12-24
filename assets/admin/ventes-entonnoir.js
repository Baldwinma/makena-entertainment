// L'entonnoir de verre : quatre étages brillants aux couleurs du site, des billets dorés qui tombent dedans, d'autres qui repartent
// sur le côté, et le grand billet au bout. Tout est tracé ici (aucune image) ; mesures et mouvement : ventes-entonnoir-calc.js.
import { el } from './dom.js';
import { mouvementReduit } from './ventes-graphes.js';
import { LARGE, PAS, PIED, TILT, etages, hauteurTotale, billets, eclat, parts } from './ventes-entonnoir-calc.js';

const TEINTES = ['--vz-tq', '--vz-vi', '--vz-mg', '--vz-or'], BLANC = [255, 255, 255], NOIR = [0, 0, 0], CX = LARGE / 2;
const memoire = new Map(); // dernières parts montrées, par clé : un filtre qui change fait bouger l'entonnoir au lieu de le remplacer
const doux = p => 1 - (1 - p) ** 3;
const lire = c => { const n = parseInt(c.trim().slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const mix = (a, b, t, o = 1) => `rgba(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')},${o})`;
const toileDe = (l, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(l)), height: Math.max(1, Math.round(h)) });
const paliers = (g, l) => { for (const [p, c] of l) g.addColorStop(p, c); return g; };

/* contour d'un billet : coins creusés et encoche ronde de chaque côté */
function contour(c, l, h, r) {
  const x = l / 2, y = h / 2, q = r * 1.1;
  c.beginPath(); c.moveTo(-x + q, -y); c.lineTo(x - q, -y); c.arc(x, -y, q, Math.PI, Math.PI / 2, true);
  c.lineTo(x, -r); c.arc(x, 0, r, -Math.PI / 2, Math.PI / 2, true); c.lineTo(x, y - q); c.arc(x, y, q, -Math.PI / 2, Math.PI, true);
  c.lineTo(-x + q, y); c.arc(-x, y, q, 0, -Math.PI / 2, true); c.lineTo(-x, r); c.arc(-x, 0, r, Math.PI / 2, -Math.PI / 2, true); c.lineTo(-x, -y + q); c.arc(-x, -y, q, Math.PI / 2, 0, true); c.closePath();
}
/** Billet doré, prêt à poser : relief du bord, reflet en biais, grain, pointillé de la souche. */
function billetDore(l, h, ech, grand) {
  const m = grand ? 6 : 2, t = toileDe((l + 2 * m) * ech, (h + 2 * m) * ech), c = t.getContext('2d'), r = h * .15, f = grand ? 1 : .5;
  c.setTransform(ech, 0, 0, ech, (l / 2 + m) * ech, (h / 2 + m) * ech);
  const or = paliers(c.createLinearGradient(-l / 2, -h * .7, l / 2, h * .7), [[0, '#8A5A0C'], [.14, '#D79A22'], [.3, '#F2C04A'], [.44, '#C98A18'], [.58, '#FFE9A0'], [.68, '#F4C552'], [.84, '#B97A12'], [1, '#E9B540']]);
  c.save(); c.translate(0, grand ? 1.6 : .7); contour(c, l, h, r); c.fillStyle = '#5A3706'; c.fill(); c.restore();
  contour(c, l, h, r); c.fillStyle = or; c.fill();
  c.save(); c.clip();
  if (grand) for (let i = 0; i < 1500; i++) { const a = Math.sin(i * 91.7) * 43758.5, b = Math.sin(i * 47.3) * 24634.6; c.fillStyle = i % 2 ? 'rgba(255,244,200,.13)' : 'rgba(90,50,0,.11)'; c.fillRect((a - Math.floor(a) - .5) * l, (b - Math.floor(b) - .5) * h, .5, .5); }
  contour(c, l, h, r); c.lineWidth = 2.6 * f; c.strokeStyle = '#7A4C08'; c.stroke(); c.lineWidth = 1.5 * f; c.strokeStyle = '#FFE59A'; c.stroke();
  c.restore();
  c.save(); c.scale(1 - 7 * f / l, 1 - 7 * f / h); contour(c, l, h, r * 1.05); c.restore(); c.lineWidth = .7 * f; c.strokeStyle = 'rgba(110,66,4,.75)'; c.stroke();
  c.save(); c.translate(0, .6 * f); c.scale(1 - 7 * f / l, 1 - 7 * f / h); contour(c, l, h, r * 1.05); c.restore(); c.lineWidth = .45 * f; c.strokeStyle = 'rgba(255,243,190,.8)'; c.stroke();
  c.fillStyle = grand ? '#1C1002' : '#5A3706'; const n = grand ? 11 : 6; for (let i = 0; i < n; i++) { c.beginPath(); c.arc(l * .27, -h * .36 + h * .72 * i / (n - 1), grand ? 1 : .55, 0, 7); c.fill(); }
  if (grand) { c.font = `600 ${h * .25}px Unbounded, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,246,205,.9)'; c.fillText('Makena', -l * .1, .9); c.fillStyle = '#6B4206'; c.fillText('Makena', -l * .1, 0); }
  return t;
}

/* un éclat blanc, plus large que haut, posé sur une arête */
function brillance(c, x, y, l, h, o) { c.save(); c.translate(x, y); c.scale(l, h); c.fillStyle = paliers(c.createRadialGradient(0, 0, 0, 0, 0, 1), [[0, `rgba(255,255,255,${o})`], [.25, `rgba(255,255,255,${o * .45})`], [1, 'rgba(255,255,255,0)']]); c.fillRect(-1, -1, 2, 2); c.restore(); }
const ovale = (c, y, r, de = 0, a = 2 * Math.PI, sens = false) => c.ellipse(CX, y, r, r * TILT, 0, de, a, sens);

/** L'intérieur d'un étage (paroi du fond et bord arrière) : dessiné avant les billets. */
function fond(c, e, k, ouvert) {
  c.beginPath(); ovale(c, e.y, e.haut); c.fillStyle = paliers(c.createLinearGradient(CX - e.haut, 0, CX + e.haut, 0), [[0, mix(k, BLANC, .5)], [.05, mix(k, NOIR, .35)], [.16, mix(k, NOIR, .3)], [.21, mix(k, BLANC, .4)], [.27, mix(k, NOIR, .62)], [.5, mix(k, NOIR, .82)], [.75, mix(k, NOIR, .62)], [.84, mix(k, BLANC, .15)], [.92, mix(k, NOIR, .45)], [1, mix(k, BLANC, .5)]]); c.fill();
  if (ouvert) { c.save(); c.clip(); brillance(c, CX - e.haut * .62, e.y - e.haut * TILT * .4, e.haut * .13, e.haut * TILT, .5); c.restore(); }
  c.beginPath(); ovale(c, e.y, e.haut - 1, Math.PI, 2 * Math.PI); c.lineWidth = 2.6; c.strokeStyle = mix(k, BLANC, .22); c.stroke();
  c.beginPath(); ovale(c, e.y, e.haut - .4, Math.PI, 2 * Math.PI); c.lineWidth = .7; c.strokeStyle = mix(k, BLANC, .8); c.stroke();
}
/** La face avant : verre épais, reflets verticaux près des bords, arêtes claires, lueur au centre du bas. */
function face(c, e, k) {
  const b = e.y + e.h, corps = () => { c.beginPath(); c.moveTo(CX - e.haut, e.y); c.lineTo(CX - e.bas - 1.5, b - 2); c.quadraticCurveTo(CX - e.bas, b, CX - e.bas * .985, b + e.bas * TILT * .17); ovale(c, b, e.bas, Math.PI * .945, Math.PI * .055, true); c.quadraticCurveTo(CX + e.bas, b, CX + e.bas + 1.5, b - 2); c.lineTo(CX + e.haut, e.y); ovale(c, e.y, e.haut, 0, Math.PI); c.closePath(); };
  corps(); c.fillStyle = paliers(c.createLinearGradient(CX - e.haut, 0, CX + e.haut, 0), [[0, mix(k, BLANC, .65)], [.035, mix(k, NOIR, .25)], [.075, mix(k, BLANC, .35)], [.12, mix(k, BLANC, .12)], [.19, mix(k, BLANC, .28)], [.205, mix(k, NOIR, .12)], [.36, mix(k, NOIR, .4)], [.52, mix(k, NOIR, .14)], [.68, mix(k, NOIR, .46)], [.8, mix(k, NOIR, .2)], [.86, mix(k, BLANC, .22)], [.9, mix(k, NOIR, .12)], [.955, mix(k, BLANC, .4)], [.975, mix(k, NOIR, .22)], [1, mix(k, BLANC, .65)]]); c.fill();
  c.save(); corps(); c.clip();
  c.fillStyle = paliers(c.createLinearGradient(0, e.y, 0, b + e.bas * TILT), [[0, mix(k, BLANC, .4, .5)], [.24, mix(k, BLANC, .2, .12)], [.6, mix(k, NOIR, .4, .16)], [1, mix(k, BLANC, .4, .42)]]); c.fillRect(0, e.y, LARGE, e.h + 30);
  brillance(c, CX, b + e.bas * TILT, e.bas * .5, 15, .5); brillance(c, CX - e.haut * .8, b - 10, 5, 20, .5); brillance(c, CX + e.haut * .82, b - 14, 4, 17, .42);
  c.beginPath(); ovale(c, b - 3, e.bas + .5, Math.PI * .03, Math.PI * .97); c.lineWidth = .8; c.strokeStyle = mix(k, BLANC, .6, .7); c.stroke();
  c.restore();
  /* arête du haut : une lèvre épaisse, deux filets clairs */
  c.beginPath(); ovale(c, e.y, e.haut - 1.4, 0, Math.PI); c.lineWidth = 3.6; c.strokeStyle = mix(k, BLANC, .3); c.stroke();
  c.beginPath(); ovale(c, e.y - .2, e.haut - 3.2, .02, Math.PI - .02); c.lineWidth = .7; c.strokeStyle = mix(k, NOIR, .45); c.stroke();
  c.beginPath(); ovale(c, e.y + .4, e.haut - .3, 0, Math.PI); c.lineWidth = .9; c.strokeStyle = mix(k, BLANC, .85); c.stroke();
  c.beginPath(); ovale(c, b + .2, e.bas - .6, Math.PI * .04, Math.PI * .96); c.lineWidth = 1; c.strokeStyle = mix(k, BLANC, .75); c.stroke();
  for (const [a, o] of [[.5, .95], [.76, .85], [.27, .8], [.95, .9], [.05, .8]]) brillance(c, CX + (e.haut - 1.5) * Math.cos(a * Math.PI), e.y + e.haut * TILT * Math.sin(a * Math.PI), a > .9 || a < .1 ? 4 : 12, 2.8, o);
  brillance(c, CX, b + e.bas * TILT, 13, 2.6, .95);
}

/** p : parts par étape (1, .14…). cle : même clé = même entonnoir, qui se transforme. billet : le bout est un achat. Rend le nœud ; .viser(i | null). */
export function dessinEntonnoir(nombres, { cle, billet = true } = {}) {
  const but = parts(nombres), n = but.length, H = hauteurTotale(n) - (billet ? 0 : PIED * .62);
  const toile = el('canvas', { 'aria-hidden': 'true' }), noeud = el('div', { class: 'vz-ent', 'data-vz-parts': but.map(x => Math.round(x * 1000) / 10).join(','), style: `--h:${H / PAS}` }, toile);
  const ancien = memoire.get(cle), reprise = ancien?.length === n && ancien.join() !== but.join() ? ancien : null;
  memoire.set(cle, but);
  const fixe = mouvementReduit();
  let p = fixe || !reprise ? but : reprise, ech = 1, teintes, calques = [], petit, grand, vise = null, force = but.map(() => 1), entree = fixe || ancien ? 1 : 0, vu = false, image = 0, t0 = null, change = null, clair = false;

  function peindre() {
    const et = etages(p);
    calques = et.map((e, i) => ['fond', 'face'].map(quoi => {
      const t = toileDe(LARGE * ech, H * ech), c = t.getContext('2d'); c.setTransform(ech, 0, 0, ech, 0, 0);
      if (quoi === 'fond') fond(c, e, teintes[i], !i);
      else { if (!clair) { c.save(); c.filter = `blur(${3 * ech}px)`; c.globalAlpha = .5; c.beginPath(); c.moveTo(CX - e.haut, e.y); c.lineTo(CX - e.bas, e.y + e.h); ovale(c, e.y + e.h, e.bas, Math.PI, 0, true); c.lineTo(CX + e.haut, e.y); c.closePath(); c.strokeStyle = mix(teintes[i], BLANC, .1); c.lineWidth = 3; c.stroke(); c.restore(); } face(c, e, teintes[i]); }
      return t;
    }));
  }
  const poserBillet = (x, b, o = 1) => { x.save(); x.translate(b.x, b.y); x.rotate(b.angle); x.scale(b.taille, b.taille); x.globalAlpha = b.alpha * o; x.drawImage(petit, -petit.width / ech / 2, -petit.height / ech / 2, petit.width / ech, petit.height / ech); x.restore(); };

  function scene(T) {
    const x = toile.getContext('2d'), et = etages(p), l = billets(T, p, et);
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, toile.width, toile.height); x.setTransform(ech, 0, 0, ech, 0, 0);
    /* arrivée : les étages se posent l'un sur l'autre */
    const la = i => doux(Math.min(1, Math.max(0, entree * (1 + .35 * (n - 1)) - .35 * i)));
    const calque = (i, q) => { const v = la(i), e = et[i], g = 1 + (vise === i ? .035 : 0) * Math.max(0, force[i]); if (!v) return; x.save(); x.globalAlpha = v * force[i]; const cy = e.y + e.h / 2; x.translate(CX, cy - (1 - v) * 60); x.scale(g, g); x.drawImage(calques[i][q], -CX, -cy, LARGE, H); x.restore(); };
    for (let i = n - 1; i >= 0; i--) {
      calque(i, 0);
      if (!i) {
        /* billets au bord : ceux qui tombent passent devant la paroi du fond et derrière la face avant ; un tas reste au fond */
        x.save(); x.beginPath(); x.rect(0, -20, LARGE, et[0].y + 20); ovale(x, et[0].y, et[0].haut - 3); x.clip();
        if (p[0]) for (let k = 0; k < 13; k++) poserBillet(x, { x: CX + (k - 6) * 11.4 + Math.sin(k * 5) * 3, y: et[0].y + 8 - Math.abs(k - 6) * .55 + Math.sin(k * 9) * 2.4, angle: Math.sin(k * 7.3) * .55, taille: 1.05, alpha: la(0) }, force[0]);
        l.filter(b => b.etage === -1).forEach(b => poserBillet(x, b, la(0)));
        x.restore();
      }
      calque(i, 1);
      /* vus à travers le verre */
      x.save(); l.filter(b => b.etage === i).forEach(b => poserBillet(x, b, .42 * force[i] * la(i))); x.restore();
    }
    l.filter(b => b.etage === 'sorti').forEach(b => poserBillet(x, b, entree));
    if (billet && p.at(-1) > 0) {
      const e = eclat(l), v = la(n - 1), y = et[n - 1].y + PAS + PIED * .47;
      x.save(); x.translate(CX, y - (1 - v) * 30 + (fixe ? 0 : Math.sin(T / 1100) * 1.6)); x.rotate(-.17 + (fixe ? 0 : Math.sin(T / 1500) * .015)); x.scale(1 + e * .06, 1 + e * .06); x.globalAlpha = v * force[n - 1];
      x.drawImage(grand, -grand.width / ech / 2, -grand.height / ech / 2, grand.width / ech, grand.height / ech);
      if (!fixe) { /* reflet qui traverse le billet */ const s = (T / 4200) % 1; contour(x, 88, 41, 6.2); x.clip(); x.globalCompositeOperation = 'overlay'; x.globalAlpha *= .9; x.fillStyle = paliers(x.createLinearGradient(-90 + s * 260, -20, -60 + s * 260, 20), [[0, 'rgba(255,255,255,0)'], [.5, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(-46, -22, 92, 44); }
      x.restore();
    }
  }

  let derniere = 0;
  function tour(T) {
    image = 0;
    if (!noeud.isConnected || !vu) return;
    t0 ??= T;
    if (T - derniere > 15) {
      derniere = T;
      if (entree < 1) entree = Math.min(1, (T - t0) / 1100);
      if (reprise && change !== 'fini') { change ??= T; const a = Math.min(1, (T - change) / 950); p = but.map((v, i) => reprise[i] + (v - reprise[i]) * doux(a)); if (a >= 1) { p = but; change = 'fini'; } peindre(); }
      force = force.map((f, i) => f + ((vise == null || vise === i ? 1 : .28) - f) * .16);
      scene(T - t0 + 9000);
    }
    image = requestAnimationFrame(tour);
  }
  const lancer = () => { if (!image && vu && !fixe) image = requestAnimationFrame(tour); };
  function mesurer() {
    const l = toile.clientWidth; if (!l) return;
    ech = l * Math.min(2.5, devicePixelRatio || 1) / LARGE; toile.width = Math.round(LARGE * ech); toile.height = Math.round(H * ech);
    const s = getComputedStyle(noeud); clair = document.documentElement.dataset.adTheme === 'clair';
    teintes = TEINTES.map(v => { const c = s.getPropertyValue(v); return /^\s*#[0-9a-f]{6}\s*$/i.test(c) ? lire(c) : [128, 128, 128]; });
    petit = billetDore(17, 9, ech * 1.3, false); grand = billetDore(88, 41, ech, true);
    peindre(); scene(derniere && t0 != null ? derniere - t0 + 9000 : 9000);
  }
  new ResizeObserver(mesurer).observe(toile);
  new IntersectionObserver(l => { vu = l.at(-1).isIntersecting; lancer(); }).observe(noeud);
  const theme = new MutationObserver(() => { if (!noeud.isConnected) return theme.disconnect(); mesurer(); });
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ad-theme'] });
  document.fonts?.ready.then(() => { if (noeud.isConnected) mesurer(); });

  return Object.assign(noeud, { viser(i) { vise = i; if (fixe) { force = force.map((_, k) => (i == null || k === i ? 1 : .28)); scene(9000); } else lancer(); } });
}
