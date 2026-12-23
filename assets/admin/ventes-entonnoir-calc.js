// L'entonnoir de verre : mesures et mouvement des billets, sans dessin. Unités : largeur 200 ; un étage = PAS de haut.
export const LARGE = 200, PAS = 84, CIEL = 66, PIED = 84, TILT = .13;
const IDEAL = [1, .8, .61, .44], GRAND = 95, CADENCE = 170, CHUTE = 1500, ETAGE = 900;

/** Part des visites encore là à chaque étape (1, .14, .05…), jamais plus qu'à l'étape d'avant. */
export const parts = nombres => nombres.reduce((l, n) => [...l, nombres[0] ? Math.min(l.at(-1) ?? 1, Math.max(0, n) / nombres[0]) : 0], []);

/** Rayon du haut et du bas de chaque étage : forme d'entonnoir, resserrée ou élargie par les vraies parts. Jamais plus large que l'étage du dessus. */
export function etages(p) {
  const r = p.reduce((l, x, i) => [...l, i ? Math.min(l[i - 1] * .86, GRAND * (IDEAL[i] * .8 + Math.sqrt(x) * .28)) : GRAND], []);
  return r.map((haut, i) => ({ y: CIEL + i * PAS, haut, bas: i + 1 < r.length ? r[i + 1] + (haut - r[i + 1]) * .16 : haut * .72, h: PAS - 9 }));
}
export const hauteurTotale = n => CIEL + n * PAS + PIED;

const hasard = (k, s) => { const x = Math.sin(k * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const serre = (a, b, t) => a + (b - a) * t;
/** Dernière étape atteinte par le billet n° k : sur la durée, exactement les parts mesurées. */
export const niveau = (k, p) => { const f = (k * .6180339887) % 1; let e = 0; while (e + 1 < p.length && f < p[e + 1]) e++; return e; };

/**
 * Billets visibles à l'instant T (ms) : [{ x, y, angle, taille, etage, alpha }].
 * etage : -1 au-dessus, 0… dedans, 'sorti' quand il quitte l'entonnoir sur le côté, 'bout' quand il en sort par le bas.
 */
export function billets(T, p, et) {
  const fin = p.length - 1, l = [], premier = Math.floor((T - CHUTE - ETAGE * (fin + 1) - 1400) / CADENCE);
  if (!p[0]) return l;
  for (let k = Math.max(0, premier); k * CADENCE <= T; k++) {
    const age = T - k * CADENCE, x0 = LARGE / 2 + (hasard(k, 1) - .5) * 88, tour = (hasard(k, 2) - .5) * 5, taille = .8 + hasard(k, 3) * .5, base = hasard(k, 4) * 6.28, e = niveau(k, p);
    if (age < CHUTE) {
      const t = age / CHUTE;
      l.push({ x: serre(LARGE / 2 + (x0 - LARGE / 2) * .45, x0, t), y: serre(-14, et[0].y + 9 * hasard(k, 5), t * t * .55 + t * .45), angle: base + tour * t, taille: taille * serre(.62, 1, t), etage: -1, alpha: Math.min(1, t * 6) });
      continue;
    }
    const dedans = age - CHUTE, i = Math.floor(dedans / ETAGE);
    if (i <= e) {
      const t = dedans / ETAGE - i, a = et[i], ecart = (x0 - LARGE / 2) / 48;
      l.push({ x: LARGE / 2 + ecart * serre(a.haut, a.bas, t) * .72, y: a.y + 8 + t * PAS, angle: base + tour * (1 + (i + t) * .5), taille: taille * serre(1, .72, (i + t) / (fin + 1)), etage: i, alpha: 1 });
      continue;
    }
    const apres = dedans - (e + 1) * ETAGE, t = apres / 1100;
    if (t > 1) continue;
    if (e === fin) { l.push({ x: LARGE / 2, y: et[fin].y + PAS + t * PIED * .3, angle: -.17, taille: 1 + t * 1.6, etage: 'bout', alpha: 1 - t }); continue; }
    const cote = hasard(k, 6) < .5 ? -1 : 1, r = et[e].bas;
    l.push({ x: LARGE / 2 + cote * (r - 4 + t * 26), y: et[e].y + PAS - 4 + 58 * t * t - 10 * t, angle: base + tour * 2 + cote * t * 2.4, taille: taille * .72, etage: 'sorti', alpha: Math.min(1, t * 8) * (1 - t) ** .7 * .8 });
  }
  return l;
}
/** Moment du dernier billet sorti par le bas (0 à 1 : éclat du grand billet), 0 si aucun récent. */
export const eclat = l => l.reduce((m, b) => (b.etage === 'bout' ? Math.max(m, b.alpha) : m), 0);
