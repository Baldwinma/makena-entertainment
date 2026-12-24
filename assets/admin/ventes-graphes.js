// Page Ventes : graphiques SVG sans dépendance (courbe d'une mesure, lignes comparées du rythme).
// Texte toujours en couleurs de texte ; couleurs de série dans le CSS.
import { el } from './dom.js';
import { nomme } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...enfants) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'texte') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
  }
  for (const x of enfants.flat()) if (x != null && x !== false) e.append(x);
  return e;
}
export const mouvementReduit = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const f1 = n => (Math.round(n * 10) / 10).toString();

/** Graduations et étiquettes en HTML par-dessus le SVG étiré (le texte ne se déforme pas) ; positions en %. */
function etiquette(classe, texte, gauche, haut) {
  return el('span', { class: 'mka-vd-et ' + classe, style: `left:${f1(gauche)}%;top:${f1(haut)}%`, texte });
}

const courbes = new Map(); // hauteurs montrées, par clé : la courbe se déforme de l'ancienne vers la nouvelle
/** Ancienne forme lue aux `n` places de la nouvelle (la période peut avoir changé de longueur). */
export const refaire = (ancienne, n) => Array.from({ length: n }, (_, i) => { const p = n > 1 ? i * (ancienne.length - 1) / (n - 1) : 0, k = Math.floor(p), t = p - k; return ancienne[k] + ((ancienne[k + 1] ?? ancienne[k]) - ancienne[k]) * t; });

/**
 * Courbe d'une mesure : points [{ jour, valeur }], reperes [{ jour, nom }] (ouvertures de phases).
 * Doigt ou souris : valeur du jour dans une bulle. À la souris, glisser choisit une période : surFenetre(du, au).
 */
export function courbe(points, { format, jourCourt, reperes = [], surFenetre, resume, cle }) {
  const L = 1000, H = 240, n = points.length;
  const max = Math.max(1, ...points.map(p => p.valeur)) * 1.06;
  const x = i => (n > 1 ? i * L / (n - 1) : L / 2);
  const y = v => H - (v / max) * H;
  const pts = points.map((p, i) => [x(i), y(p.valeur)]);
  const tracer = pts => pts.map(([a, b], i) => { if (!i) return `M${f1(a)} ${f1(b)}`; const [c, d] = pts[i - 1], m = f1((a + c) / 2); return `C${m} ${f1(d)} ${m} ${f1(b)} ${f1(a)} ${f1(b)}`; }).join('');
  const fermer = d => `${d}L${f1(x(n - 1))} ${H}L${f1(x(0))} ${H}Z`, trait = tracer(pts);
  const aire = trait ? svg('path', { d: fermer(trait), class: 'vz-aire' }) : null, ligne = trait ? svg('path', { d: trait, class: 'vz-trait' }) : null;
  const ancienne = cle && courbes.get(cle), hauteurs = pts.map(p => p[1]);
  if (cle && n) courbes.set(cle, hauteurs);
  if (ancienne && n && !mouvementReduit() && ancienne.join() !== hauteurs.join()) {
    const de = refaire(ancienne, n); let t0 = null;
    const poser = e => { const d = tracer(pts.map(([a, b], i) => [a, de[i] + (b - de[i]) * e])); ligne.setAttribute('d', d); aire.setAttribute('d', fermer(d)); };
    const pas = T => { t0 ??= T; const p = Math.min(1, (T - t0) / 750); poser(1 - (1 - p) ** 3); if (p < 1) requestAnimationFrame(pas); };
    poser(0); requestAnimationFrame(pas);
  }
  /* repères : première phase ouverte à cet endroit, les suivantes seulement si leur nom a la place */
  let dernier = -Infinity;
  const reps = reperes.map(r => ({ ...r, i: points.findIndex(p => p.jour >= r.jour) })).filter(r => { const ok = r.i >= 0 && x(r.i) - dernier >= 260; if (ok) dernier = x(r.i); return ok; });
  const choix = svg('rect', { class: 'vz-choix', y: 0, height: H, hidden: true });
  const croix = svg('line', { class: 'vz-croix', y1: 0, y2: H, hidden: true });
  const dessin = svg('svg', { viewBox: `0 0 ${L} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    ...reps.map(r => svg('line', { class: 'vz-repere', x1: f1(x(r.i)), x2: f1(x(r.i)), y1: 0, y2: H })),
    aire, ligne, choix, croix);
  const point = el('i', { class: 'vz-point', hidden: true }), bulle = el('span', { class: 'vz-bulle', hidden: true });
  const plot = el('div', { class: 'vz-plot', role: 'img', 'aria-label': resume }, dessin, point, bulle,
    ...reps.map(r => { const g = x(r.i) / L * 100; return el('span', { class: 'vz-rep-n' + (g > 60 ? ' vz-rep-n--g' : ''), style: g > 60 ? `right:${f1(100 - g)}%` : `left:${f1(g)}%`, texte: r.nom }); }));
  const index = e => { const r = plot.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left) / r.width * (n - 1)))); };
  const montrer = i => {
    const g = x(i) / L * 100;
    point.hidden = bulle.hidden = false; croix.removeAttribute('hidden');
    croix.setAttribute('x1', f1(x(i))); croix.setAttribute('x2', f1(x(i)));
    point.style.left = g + '%'; point.style.top = pts[i][1] / H * 100 + '%';
    bulle.textContent = nomme(jourCourt(points[i].jour), format(points[i].valeur));
    bulle.style.left = `clamp(${bulle.offsetWidth / 2 + 2}px, ${g}%, calc(100% - ${bulle.offsetWidth / 2 + 2}px))`;
  };
  const cacher = () => { point.hidden = bulle.hidden = true; croix.setAttribute('hidden', ''); };
  let depart = null;
  if (n) {
    plot.addEventListener('pointerdown', e => { montrer(index(e)); if (e.pointerType === 'mouse' && surFenetre) { e.preventDefault(); depart = index(e); plot.setPointerCapture?.(e.pointerId); } });
    plot.addEventListener('pointermove', e => {
      const i = index(e); montrer(i);
      if (depart == null || depart === i) return;
      const [a, b] = depart < i ? [depart, i] : [i, depart];
      choix.removeAttribute('hidden'); choix.setAttribute('x', f1(x(a))); choix.setAttribute('width', f1(x(b) - x(a)));
    });
    plot.addEventListener('pointerup', e => {
      if (depart == null) return;
      const i = index(e), [a, b] = depart < i ? [depart, i] : [i, depart];
      depart = null; choix.setAttribute('hidden', '');
      if (b > a) surFenetre(points[a].jour, points[b].jour);
    });
    plot.addEventListener('pointercancel', () => { depart = null; choix.setAttribute('hidden', ''); cacher(); });
    plot.addEventListener('pointerleave', () => { if (depart == null) cacher(); });
  }
  return el('div', { class: 'vz-courbe', 'data-vz-courbe': true }, plot,
    n ? el('div', { class: 'vz-axe', 'aria-hidden': 'true' }, el('span', { texte: jourCourt(points[0].jour) }), n > 1 ? el('span', { texte: jourCourt(points[n - 1].jour) }) : null) : null);
}

/**
 * Lignes comparées (rythme) : séries [{ points [{ j, cumul }], classe }], axe J décroissant de gauche à droite,
 * capacité (ligne pointillée) et prévision (segment pointillé jusqu'à J0).
 */
export function lignesRythme(series, { capacite, prevision, jAujourdhui, resume, format }) {
  const L = 1000, H = 240;
  const jMax = Math.max(1, ...series.flatMap(s => s.points.map(p => p.j)));
  const max = Math.max(1, capacite || 0, prevision || 0, ...series.flatMap(s => s.points.map(p => p.cumul))) * 1.05;
  const x = j => (jMax - j) / jMax * L;
  const y = v => H - v / max * H;
  const chemin = pts => 'M' + pts.map(p => `${f1(x(p.j))} ${f1(y(p.cumul))}`).join('L');
  const fin = series[0]?.points.at(-1);
  const dessin = svg('svg', { viewBox: `0 0 ${L} ${H}`, class: 'mka-vd-svg', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    ...[0.5, 1].map(k => svg('line', { class: 'mka-vd-grad', x1: 0, x2: L, y1: f1(y(max / 1.05 * k)), y2: f1(y(max / 1.05 * k)) })),
    capacite ? svg('line', { class: 'mka-vd-cap', x1: 0, x2: L, y1: f1(y(capacite)), y2: f1(y(capacite)) }) : null,
    ...series.filter(s => s.points.length > 1).map(s => svg('path', { d: chemin(s.points), class: `mka-vd-ligne ${s.classe} mka-vd-trace`, pathLength: '1' })),
    fin && prevision != null && jAujourdhui > 0 ? svg('line', { class: 'mka-vd-prev', x1: f1(x(fin.j)), y1: f1(y(fin.cumul)), x2: L, y2: f1(y(prevision)) }) : null);
  const point = fin ? el('span', { class: 'mka-vd-point', style: `left:${f1(x(fin.j) / L * 100)}%;top:${f1(y(fin.cumul) / H * 100)}%` }) : null;
  const plot = el('div', { class: 'mka-vd-plot', role: 'img', 'aria-label': resume }, dessin, point);
  const axeY = el('div', { class: 'mka-vd-axe-y', 'aria-hidden': 'true' }, ...[1, 0.5, 0].map(k => etiquette('', format(Math.round(max / 1.05 * k)), 100, y(max / 1.05 * k) / H * 100)));
  const axeX = el('div', { class: 'mka-vd-axe-x', 'aria-hidden': 'true' }, ...[jMax, Math.round(jMax / 2), 0].filter((v, i, l) => l.indexOf(v) === i).map(j => etiquette('', `J-${j}`, x(j) / L * 100, 0)));
  return el('div', { class: 'mka-vd-graphe' }, axeY, plot, el('span'), axeX);
}
