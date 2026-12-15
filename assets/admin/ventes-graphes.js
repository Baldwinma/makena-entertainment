// Ventes, onglet Dashboard : petits graphiques SVG sans dépendance (courbe avec fenêtre glissée, mini-courbes,
// anneaux, lignes comparées, anneau simple). Texte toujours en couleurs de texte ; couleurs de série dans le CSS
// (--vd-c1…--vd-c5, palette vérifiée daltonisme sur la surface sombre).
import { el } from './dom.js';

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

/** Compteur qui monte de 0 à la valeur (sauf mouvement réduit) ; format(n) → texte. */
export function compteur(noeud, valeur, format) {
  noeud.textContent = format(valeur);
  if (mouvementReduit() || !valeur || typeof requestAnimationFrame !== 'function') return noeud;
  const debut = performance.now(), duree = 700;
  const pas = maintenant => {
    const p = Math.min(1, (maintenant - debut) / duree), e = 1 - (1 - p) ** 3;
    noeud.textContent = format(p < 1 ? Math.round(valeur * e) : valeur);
    if (p < 1 && noeud.isConnected) requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
  return noeud;
}

/** Mini-courbe (aire + trait) d'une suite de valeurs. */
export function miniCourbe(valeurs) {
  if (valeurs.length < 2) return null;
  const L = 100, H = 28, max = Math.max(1, ...valeurs), pas = L / (valeurs.length - 1);
  const pts = valeurs.map((v, i) => [i * pas, H - 2 - (v / max) * (H - 4)]);
  const trait = 'M' + pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L');
  return svg('svg', { viewBox: `0 0 ${L} ${H}`, class: 'ad-vd-spark', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    svg('path', { d: `${trait}L${L} ${H}L0 ${H}Z`, class: 'ad-vd-spark-aire' }),
    svg('path', { d: trait, class: 'ad-vd-spark-trait ad-vd-trace', pathLength: '1' }));
}

/** Graduations et étiquettes en HTML par-dessus le SVG étiré (le texte ne se déforme pas) ; positions en %. */
function etiquette(classe, texte, gauche, haut) {
  return el('span', { class: 'ad-vd-et ' + classe, style: `left:${f1(gauche)}%;top:${f1(haut)}%`, texte });
}

/**
 * Courbe de l'encaissé : points [{ jour, valeur }], repères [{ jour, nom }] (ouvertures de releases).
 * On glisse sur la courbe pour choisir une période : surFenetre(du, au). Survol : valeur du jour.
 */
export function courbeEncaisse(points, { format, jourCourt, reperes = [], surFenetre, resume, fenetre }) {
  const L = 1000, H = 240, n = points.length;
  const max = Math.max(1, ...points.map(p => p.valeur));
  const x = i => (n > 1 ? i * L / (n - 1) : L / 2);
  const y = v => H - (v / max) * (H - 8);
  const pc = (vx, vy) => [vx / L * 100, vy / H * 100];
  const pts = points.map((p, i) => [x(i), y(p.valeur)]);
  const trait = pts.length ? 'M' + pts.map(([a, b]) => `${f1(a)} ${f1(b)}`).join('L') : '';
  const lignesGrad = [0.5, 1].map(k => svg('line', { class: 'ad-vd-grad', x1: 0, x2: L, y1: f1(y(max * k)), y2: f1(y(max * k)) }));
  const indexDe = jour => points.findIndex(p => p.jour >= jour);
  const reps = reperes.map(r => ({ ...r, i: indexDe(r.jour) })).filter(r => r.i >= 0);
  const choix = svg('rect', { class: 'ad-vd-fenetre', y: 0, height: H, hidden: true });
  const croix = svg('line', { class: 'ad-vd-croix', y1: 0, y2: H, hidden: true });
  const dessin = svg('svg', { viewBox: `0 0 ${L} ${H}`, class: 'ad-vd-svg', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    ...lignesGrad, ...reps.map(r => svg('line', { class: 'ad-vd-repere', x1: f1(x(r.i)), x2: f1(x(r.i)), y1: 0, y2: H })),
    trait ? svg('path', { d: `${trait}L${f1(x(n - 1))} ${H}L${f1(x(0))} ${H}Z`, class: 'ad-vd-aire' }) : null,
    trait ? svg('path', { d: trait, class: 'ad-vd-trait ad-vd-trace', pathLength: '1' }) : null,
    choix, croix);
  const zone = el('div', { class: 'ad-vd-zone' });
  const plot = el('div', { class: 'ad-vd-plot', role: 'img', 'aria-label': resume }, dessin, zone,
    ...reps.map(r => etiquette('ad-vd-et--rep', r.nom, ...pc(x(r.i), 0))));
  const axeY = el('div', { class: 'ad-vd-axe-y', 'aria-hidden': 'true' }, ...[1, 0.5, 0].map(k => etiquette('', format(max * k, true), 100, y(max * k) / H * 100)));
  const axeX = el('div', { class: 'ad-vd-axe-x', 'aria-hidden': 'true' }, ...(n ? [0, Math.floor((n - 1) / 2), n - 1] : []).filter((v, i, l) => l.indexOf(v) === i).map(i => etiquette('', jourCourt(points[i].jour), x(i) / L * 100, 0)));
  const info = el('p', { class: 'ad-vd-info', 'aria-hidden': 'true' });
  const montrer = i => { const p = points[i]; if (p) info.textContent = `${jourCourt(p.jour)} · ${format(p.valeur)}`; };
  const indexSous = evt => {
    const r = zone.getBoundingClientRect();
    return Math.max(0, Math.min(n - 1, Math.round((evt.clientX - r.left) / r.width * (n - 1))));
  };
  const peindre = (a, b) => { const [i, j] = a <= b ? [a, b] : [b, a]; choix.removeAttribute('hidden'); choix.setAttribute('x', f1(x(i) - 2)); choix.setAttribute('width', f1(Math.max(4, x(j) - x(i) + 4))); };
  if (fenetre) { const i = indexDe(fenetre.du), j = points.findLastIndex(p => p.jour <= fenetre.au); if (i >= 0 && j >= i) peindre(i, j); }
  let depart = null;
  zone.addEventListener('pointerdown', e => { if (!n) return; e.preventDefault(); depart = indexSous(e); zone.setPointerCapture?.(e.pointerId); peindre(depart, depart); });
  zone.addEventListener('pointermove', e => {
    if (!n) return;
    const i = indexSous(e);
    croix.removeAttribute('hidden'); croix.setAttribute('x1', f1(x(i))); croix.setAttribute('x2', f1(x(i)));
    montrer(i);
    if (depart != null) peindre(depart, i);
  });
  zone.addEventListener('pointerleave', () => { if (depart == null) croix.setAttribute('hidden', ''); if (n && depart == null) montrer(n - 1); });
  const finir = e => {
    if (depart == null) return;
    const i = indexSous(e), [a, b] = depart <= i ? [depart, i] : [i, depart];
    depart = null;
    if (b > a && surFenetre) surFenetre(points[a].jour, points[b].jour); else if (!fenetre) choix.setAttribute('hidden', '');
  };
  zone.addEventListener('pointerup', finir);
  zone.addEventListener('pointercancel', () => { depart = null; });
  if (n) montrer(n - 1);
  return { graphe: el('div', { class: 'ad-vd-graphe' }, axeY, plot, el('span'), axeX), info };
}

/** Arc d'anneau entre deux angles (radians, 0 en haut) et deux rayons. */
function arc(a0, a1, r0, r1) {
  const p = (a, r) => `${f1(500 + r * Math.sin(a))} ${f1(500 - r * Math.cos(a))}`;
  const grand = a1 - a0 > Math.PI ? 1 : 0;
  if (a1 - a0 >= Math.PI * 2 - 1e-6) a1 = a0 + Math.PI * 2 - 1e-4;
  return `M${p(a0, r1)}A${r1} ${r1} 0 ${grand} 1 ${p(a1, r1)}L${p(a1, r0)}A${r0} ${r0} 0 ${grand} 0 ${p(a0, r0)}Z`;
}

/**
 * Anneaux : racine { nom, valeur, enfants } sur 3 niveaux au plus ; couleur(chemin) → classe de couleur ;
 * surClic(chemin) au clic d'un arc (chemin = noeuds depuis la racine affichée).
 */
export function anneaux(racine, { couleur, surClic, libelle, centre }) {
  const rayons = [[170, 290], [300, 400], [410, 490]];
  const arcs = [];
  const poser = (noeud, a0, a1, niveau, chemin) => {
    if (niveau >= rayons.length || !noeud.valeur) return;
    let a = a0;
    for (const enfant of noeud.enfants || []) {
      if (!enfant.valeur) continue;
      const b = a + (a1 - a0) * enfant.valeur / noeud.valeur;
      const route = [...chemin, enfant];
      const [r0, r1] = rayons[niveau];
      const g = svg('path', { d: arc(a + 0.004, b - 0.004, r0, r1), class: `ad-vd-arc ${couleur(route)} ad-vd-arc--n${niveau}`, tabindex: '0', role: 'button', 'aria-label': libelle(route) },
        svg('title', { texte: libelle(route) }));
      g.addEventListener('click', () => surClic(route));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); surClic(route); } });
      arcs.push(g);
      poser(enfant, a, b, niveau + 1, route);
      a = b;
    }
  };
  poser(racine, 0, Math.PI * 2, 0, []);
  return svg('svg', { viewBox: '0 0 1000 1000', class: 'ad-vd-anneaux-svg' }, ...arcs,
    svg('text', { x: 500, y: 485, 'text-anchor': 'middle', class: 'ad-vd-centre-l', texte: centre.libelle }),
    svg('text', { x: 500, y: 545, 'text-anchor': 'middle', class: 'ad-vd-centre-v', texte: centre.valeur }));
}

/** Anneau simple (part par type) : parts [{ cle, valeur, classe }]. */
export function anneauSimple(parts, { resume }) {
  const total = parts.reduce((a, p) => a + p.valeur, 0);
  let a = 0;
  const arcs = total ? parts.filter(p => p.valeur).map(p => { const b = a + Math.PI * 2 * p.valeur / total; const d = arc(a + 0.01, b - 0.01, 330, 470); a = b; return svg('path', { d, class: `ad-vd-arc ${p.classe}` }); }) : [svg('circle', { cx: 500, cy: 500, r: 400, class: 'ad-vd-anneau-vide' })];
  return svg('svg', { viewBox: '0 0 1000 1000', class: 'ad-vd-donut-svg', role: 'img', 'aria-label': resume }, ...arcs);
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
  const dessin = svg('svg', { viewBox: `0 0 ${L} ${H}`, class: 'ad-vd-svg', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    ...[0.5, 1].map(k => svg('line', { class: 'ad-vd-grad', x1: 0, x2: L, y1: f1(y(max / 1.05 * k)), y2: f1(y(max / 1.05 * k)) })),
    capacite ? svg('line', { class: 'ad-vd-cap', x1: 0, x2: L, y1: f1(y(capacite)), y2: f1(y(capacite)) }) : null,
    ...series.filter(s => s.points.length > 1).map(s => svg('path', { d: chemin(s.points), class: `ad-vd-ligne ${s.classe} ad-vd-trace`, pathLength: '1' })),
    fin && prevision != null && jAujourdhui > 0 ? svg('line', { class: 'ad-vd-prev', x1: f1(x(fin.j)), y1: f1(y(fin.cumul)), x2: L, y2: f1(y(prevision)) }) : null);
  const point = fin ? el('span', { class: 'ad-vd-point', style: `left:${f1(x(fin.j) / L * 100)}%;top:${f1(y(fin.cumul) / H * 100)}%` }) : null;
  const plot = el('div', { class: 'ad-vd-plot', role: 'img', 'aria-label': resume }, dessin, point);
  const axeY = el('div', { class: 'ad-vd-axe-y', 'aria-hidden': 'true' }, ...[1, 0.5, 0].map(k => etiquette('', format(Math.round(max / 1.05 * k)), 100, y(max / 1.05 * k) / H * 100)));
  const axeX = el('div', { class: 'ad-vd-axe-x', 'aria-hidden': 'true' }, ...[jMax, Math.round(jMax / 2), 0].filter((v, i, l) => l.indexOf(v) === i).map(j => etiquette('', `J-${j}`, x(j) / L * 100, 0)));
  return el('div', { class: 'ad-vd-graphe' }, axeY, plot, el('span'), axeX);
}
