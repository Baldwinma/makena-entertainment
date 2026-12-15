// Paiement en plusieurs fois des billets : règles par billet (document app_settings « site:paiement-plusieurs-fois »,
// écran Billets et prix) et échéancier d'une commande. Montants en centimes, dates AAAA-MM-JJ (UTC).
// Le premier paiement (acompte) est encaissé au paiement Stripe ; les suivants sont prélevés par la fonction
// planifiée paiement-echeances, sur la carte enregistrée. La dernière échéance tombe au plus tard « jours_avant »
// jours avant la première soirée de la commande ; s'il manque de temps on réduit le nombre de fois (2 au minimum).
const CLE = 'site:paiement-plusieurs-fois';
const FOIS_MIN = 2;
const FOIS_MAX = 5;
const POURCENT_MAX = 90;
const RYTHMES = ['mois', 'deux_semaines'];
const EMAILS = ['confirmation', 'rappel', 'recu', 'echec'];
const JOUR_MS = 86400000;

const entier = (v, min, max, defaut) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : defaut;
};
const nombre = (v, min, max, defaut) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defaut;
};

/** Règle propre (bornes appliquées) ; null si le billet manque. */
function regle(r) {
  const billet = String(r?.billet ?? '').trim();
  if (!billet) return null;
  const pourcentage = r.acompte_type === 'pourcentage';
  const emails = Object.fromEntries(EMAILS.map(k => [k, r.emails?.[k] !== false]));
  return {
    billet,
    actif: r.actif !== false,
    fois: entier(r.fois, FOIS_MIN, FOIS_MAX, 3),
    acompte_type: pourcentage ? 'pourcentage' : 'montant',
    acompte: pourcentage ? nombre(r.acompte, 1, POURCENT_MAX, 30) : nombre(r.acompte, 0, 100000, 0),
    rythme: RYTHMES.includes(r.rythme) ? r.rythme : 'mois',
    jours_avant: entier(r.jours_avant, 0, 365, 30),
    relances: entier(r.relances, 0, 5, 3),
    min: nombre(r.min, 0, 100000, 0),
    emails,
  };
}

/** Document propre : une règle par billet (la première gagne). */
function normaliser(doc) {
  const vues = new Set();
  const regles = (Array.isArray(doc?.regles) ? doc.regles : []).map(regle).filter(r => r && !vues.has(r.billet) && vues.add(r.billet));
  return { regles };
}

const versDate = s => new Date(String(s).slice(0, 10) + 'T00:00:00Z');
const texteDate = d => d.toISOString().slice(0, 10);

/** Date + n périodes ; un mois plus court garde son dernier jour (31 janvier + 1 mois = 28 février). */
function ajouterPeriode(date, rythme, n) {
  const d = versDate(date);
  if (rythme === 'deux_semaines') return texteDate(new Date(d.getTime() + n * 14 * JOUR_MS));
  const jour = d.getUTCDate();
  const cible = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const dernier = new Date(Date.UTC(cible.getUTCFullYear(), cible.getUTCMonth() + 1, 0)).getUTCDate();
  cible.setUTCDate(Math.min(jour, dernier));
  return texteDate(cible);
}

const MOIS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Premier jour d'une date du catalogue (« June 5, 2027 », « June 30 - July 7, 2026 », ISO) en AAAA-MM-JJ ; '' si illisible. */
function premierJour(texte) {
  const s = String(texte || '');
  const iso = /\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(s);
  if (iso) return iso[0];
  const m = /([A-Za-z]{3,})\.?\s+(\d{1,2})\b/.exec(s);
  const an = [...s.matchAll(/\b(20\d\d)\b/g)].pop()?.[1];
  const mois = m ? MOIS.indexOf(m[1].slice(0, 3).toLowerCase()) : -1;
  return mois < 0 || !an ? '' : `${an}-${String(mois + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

const moinsJours = (date, n) => texteDate(new Date(versDate(date).getTime() - n * JOUR_MS));

/**
 * Échéancier d'une commande, ou null si le paiement en plusieurs fois n'est pas proposé.
 * articles : [{ ticketId, quantite, montant (centimes, prix unitaire), date (première soirée) }] ;
 * total : montant payé en une fois (frais compris), en centimes.
 */
function planCommande({ articles, total, config, aujourdhui }) {
  const regles = new Map(normaliser(config).regles.map(r => [r.billet, r]));
  const lignes = (articles || []).map(a => ({ ...a, regle: regles.get(a.ticketId), q: Math.max(1, Number(a.quantite) || 1) }));
  if (!lignes.length || !(total > 0) || lignes.some(l => !l.regle?.actif || !l.date)) return null;
  const sousTotal = lignes.reduce((s, l) => s + l.montant * l.q, 0);
  if (!(sousTotal > 0) || sousTotal < Math.max(...lignes.map(l => l.regle.min)) * 100) return null;

  const acompte = lignes.reduce((s, l) => s + (l.regle.acompte_type === 'montant'
    ? Math.round(l.regle.acompte * 100) * l.q
    : Math.round(total * (l.montant * l.q / sousTotal) * l.regle.acompte / 100)), 0);
  if (!(acompte > 0) || acompte >= total) return null;

  const rythme = lignes.some(l => l.regle.rythme === 'deux_semaines') ? 'deux_semaines' : 'mois';
  const limite = lignes.map(l => moinsJours(l.date, l.regle.jours_avant)).sort()[0];
  const jour = String(aujourdhui).slice(0, 10);
  let fois = Math.min(...lignes.map(l => l.regle.fois));
  while (fois >= FOIS_MIN && ajouterPeriode(jour, rythme, fois - 1) > limite) fois--;
  if (fois < FOIS_MIN) return null;

  const reste = total - acompte;
  const n = fois - 1;
  const part = Math.floor(reste / n);
  const echeances = Array.from({ length: n }, (_, i) => ({
    date: ajouterPeriode(jour, rythme, i + 1),
    montant: i === n - 1 ? reste - part * (n - 1) : part,
  }));
  const emails = Object.fromEntries(EMAILS.map(k => [k, lignes.every(l => l.regle.emails[k])]));
  return { fois, acompte, total, rythme, echeances, relances: Math.min(...lignes.map(l => l.regle.relances)), emails };
}

/** Frais de carte ajoutés au paiement (Makena reçoit le montant des billets après la part de Stripe : 2,9 % + 30). */
const fraisCarte = sousTotal => Math.ceil((sousTotal + 30) / (1 - 0.029)) - sousTotal;

/** Règles enregistrées (client Supabase) ; { regles: [] } si le document manque. */
async function lireConfig(supabase) {
  const { data, error } = await supabase.from('app_settings').select('value').eq('key', CLE).maybeSingle();
  if (error) throw error;
  try { return normaliser(data?.value ? JSON.parse(data.value) : null); } catch { return { regles: [] }; }
}

/* Échéancier gardé dans les métadonnées Stripe (500 caractères par valeur) :
   { a: acompte, r: relances, m: e-mails actifs (initiales c r u e), e: [[date, montant, état, essais, prochain essai]] }.
   État : 0 à payer, 1 payé, 2 refusé (nouvel essai prévu le « prochain essai »). */
const INITIALES = { confirmation: 'c', rappel: 'r', recu: 'u', echec: 'e' };
const ETATS = ['a_payer', 'paye', 'refuse'];

function versMeta(plan, { relances } = {}) {
  return JSON.stringify({
    a: plan.acompte,
    r: relances ?? plan.relances ?? 3,
    m: EMAILS.filter(k => plan.emails?.[k] !== false).map(k => INITIALES[k]).join(''),
    e: plan.echeances.map(e => {
      const t = [e.date, e.montant, Math.max(0, ETATS.indexOf(e.etat || 'a_payer')), e.essais || 0];
      return e.prochain ? [...t, e.prochain] : t;
    }),
  });
}

function depuisMeta(texte) {
  try {
    const v = JSON.parse(texte);
    if (!Array.isArray(v?.e)) return null;
    return {
      acompte: v.a,
      relances: Number.isFinite(v.r) ? v.r : 3,
      emails: Object.fromEntries(EMAILS.map(k => [k, typeof v.m === 'string' ? v.m.includes(INITIALES[k]) : true])),
      echeances: v.e.map(([date, montant, etat, essais, prochain]) => ({ date, montant, etat: ETATS[etat] || 'a_payer', essais: essais || 0, ...(prochain ? { prochain } : {}) })),
    };
  } catch {
    return null;
  }
}

module.exports = { CLE, premierJour, lireConfig, fraisCarte, FOIS_MIN, FOIS_MAX, POURCENT_MAX, RYTHMES, EMAILS, normaliser, ajouterPeriode, planCommande, versMeta, depuisMeta };
