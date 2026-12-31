// Billetterie : calculs purs de l'écran (état d'un billet, places restantes, marches, changements en masse). Testable sous node.
import { finDe, estArchive } from './billets-cartes-calc.js';

const MOIS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Premier jour d'une date du catalogue (« June 5 - June 13, 2027 ») en AAAA-MM-JJ ; '' si illisible. */
export function premierJour(texte) {
  const s = String(texte || '');
  const iso = /\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(s);
  if (iso) return iso[0];
  const m = /([A-Za-z]{3,})\.?\s+(\d{1,2})\b/.exec(s);
  const an = [...s.matchAll(/\b(20\d\d)\b/g)].pop()?.[1];
  const mois = m ? MOIS.indexOf(m[1].slice(0, 3).toLowerCase()) : -1;
  return mois < 0 || !an ? '' : `${an}-${String(mois + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

const PRESQUE = { places: 6, part: .12 }; /* « plus que n » : phase presque finie, le prix va monter */
const estPass = tk => !!tk.pass || /(^|_)pass(_|$)/.test(String(tk.id)) || /\bpass\b/i.test(String(tk.name));

/** Places restantes d'une phase ; null = sans limite. Ventes inconnues : toutes les places. */
export const resteDe = p => (p.epuisee ? 0 : p.cap == null ? null : Math.max(0, p.cap - (p.vendus || 0)));
/** Part vendue d'une phase, en pour cent. */
export const partDe = p => (p.epuisee && !p.terminee ? 100 : p.cap ? Math.min(100, 100 * (p.vendus || 0) / p.cap) : 0);

/**
 * Billet d'admin-ticket-config → ce que l'écran montre.
 * etat : vente | vite (la phase finit bientôt, une plus chère suit) | complet | ferme (pas ouvert sur le site) | passe.
 * ici : rang de la phase en cours (-1 si tout est vendu) ; reste : places connues ; sansLimite : une phase restante n'a pas de limite.
 */
export function lireBillet(tk, auj) {
  const phases = (tk.tiers || []).map(x => ({ id: x.id, nom: x.name, prix: x.effectivePrice ?? null, cap: x.effectiveCapacity ?? null, vendus: Number.isFinite(x.vendues) ? x.vendues : null, epuisee: !!x.epuisee, active: !!x.active, ...(x.terminee ? { terminee: true } : {}) }));
  const active = phases.findIndex(p => p.active), ici = active >= 0 ? active : phases.findIndex(p => !p.epuisee);
  const passe = estArchive(tk, auj), p = phases[ici], suite = phases[ici + 1] || null, n = p ? resteDe(p) : 0;
  const complet = ici < 0 || (tk.enVente === false && active < 0);
  const vite = !!suite && n != null && n > 0 && p.vendus != null && p.prix < suite.prix && (n <= PRESQUE.places || n / p.cap <= PRESQUE.part);
  const restantes = phases.filter(x => !x.epuisee);
  return {
    id: tk.id, nom: tk.name, devise: tk.currency || 'usd', debut: premierJour(tk.date), fin: finDe(tk.date), pass: estPass(tk), phases, ici, suite,
    etat: passe ? 'passe' : tk.fermee ? 'ferme' : complet ? 'complet' : vite ? 'vite' : 'vente',
    resteIci: n, reste: complet && !tk.fermee ? 0 : restantes.reduce((s, x) => s + (resteDe(x) || 0), 0), sansLimite: restantes.some(x => x.cap == null),
    vendus: phases.some(x => x.vendus != null) ? phases.reduce((s, x) => s + (x.vendus || 0), 0) : null,
    inconnu: !passe && !tk.fermee && phases.some(x => x.vendus == null),
  };
}

/** Marche : largeur selon les places (racine carrée ; sans limite = la plus large), hauteur selon le prix (en %). */
export function marches(phases) {
  const connues = phases.map(p => p.cap).filter(Boolean), grande = Math.max(100, ...connues), cher = Math.max(1, ...phases.map(p => p.prix || 0));
  return phases.map(p => ({ l: Number(Math.sqrt(p.cap == null ? grande : Math.max(1, p.cap)).toFixed(2)), h: Number((6 + 94 * (p.prix || 0) / cher).toFixed(1)), p: Number(partDe(p).toFixed(1)) }));
}

/** Soirées par date, puis pass ; archives : la plus récente d'abord. */
export const trier = (l, archives) => [...l].sort((a, b) => (archives ? (b.fin || '').localeCompare(a.fin || '') : (a.debut || '9').localeCompare(b.debut || '9')));

/** Le billet dont le prix monte le plus tôt (le moins de places avant la phase suivante). */
export const prochain = l => l.filter(x => x.etat === 'vite').sort((a, b) => a.resteIci - b.resteIci)[0] || null;

/**
 * Changement en masse → [{ billet, phase, avant, apres, corps }] ; null si la valeur n'est pas un nombre.
 * quoi : prix (centimes) | places ; mode : plus | pct | fixer ; phase : '' = pas encore épuisées, '*' = toutes, sinon un nom.
 * Places fixées à vide = sans limite. Jamais moins que les places déjà vendues, jamais un prix négatif.
 */
export function calculerMasse(billets, { quoi, mode, phase = '', valeur }) {
  const brut = String(valeur ?? '').trim().replace(',', '.'), libre = quoi === 'places' && mode === 'fixer' && brut === '';
  if (!libre && !(quoi === 'places' && mode !== 'pct' ? /^-?\d+$/ : /^-?\d+(\.\d{1,2})?$/).test(brut)) return null;
  if (mode === 'fixer' && Number(brut) < 0) return null;
  const v = Number(brut), sortie = [];
  for (const b of billets) for (const p of b.phases) {
    if (phase === '' ? p.epuisee : phase !== '*' && p.nom !== phase) continue;
    const avant = quoi === 'prix' ? p.prix : p.cap;
    let apres;
    if (libre) apres = null;
    else if (avant == null && mode !== 'fixer') continue;
    else {
      const x = quoi === 'prix' ? v * 100 : v;
      apres = Math.max(quoi === 'prix' ? 0 : p.vendus || 0, Math.round(mode === 'fixer' ? x : mode === 'pct' ? avant * (1 + v / 100) : avant + x));
    }
    if (apres === avant) continue;
    sortie.push({ billet: b, phase: p, avant, apres, corps: { ticketId: b.id, tierId: p.id, priceCents: quoi === 'prix' ? apres : p.prix, capacity: quoi === 'prix' ? p.cap : apres } });
  }
  return sortie;
}

/** Identifiant d'un nouveau billet : site_<préfixe>_<nom>, jamais déjà pris. */
export function nouvelId(prefixe, nom, pris) {
  const net = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const base = ['site', net(prefixe), net(nom) || 'billet'].filter(Boolean).join('_').slice(0, 58).replace(/_+$/, '');
  let id = base;
  for (let i = 2; pris.has(id); i++) id = `${base}_${i}`;
  return id;
}
