// FAQ automatique : un guide lié à une destination reprend les soirées de son programme (une seule saisie).
// Section « auto » (nuit, jour, tout) : ses cartes viennent du programme, chacune mène à sa soirée (#soiree-…).
// Jetons dans l'intro, les textes de section et les réponses : {nombre}, {nuits}, {jours}, {soirees}.

const MOIS_C = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MOIS_L = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const JOUR = /^(\d{4})-(\d{2})-(\d{2})$/;

/** « 22:00 » → « 10 PM », « 22:30 » → « 10:30 PM » ; vide si l'heure est illisible. */
function heure(h) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h || '');
  if (!m) return '';
  const n = Number(m[1]) % 24, mn = m[2];
  return `${n % 12 || 12}${mn === '00' ? '' : ':' + mn} ${n < 12 ? 'AM' : 'PM'}`;
}

function quand(ev) {
  const m = JOUR.exec(ev.date || '');
  if (!m) return '';
  const jour = `${MOIS_C[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
  const h = [heure(ev.debut), heure(ev.fin)].filter(Boolean).join(' – ');
  return h ? `${jour} · ${h}` : jour;
}

const jourLong = d => { const m = JOUR.exec(d || ''); return m ? `${MOIS_L[Number(m[2]) - 1]} ${Number(m[3])}` : ''; };
const estJour = t => t === 'jour' || t === 'bateau';
const FILTRES = { nuit: ev => ev.type === 'nuit', jour: ev => estJour(ev.type), tout: () => true };

/** « A, B and C » */
const liste = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

function remplacer(texte, valeurs) {
  return typeof texte === 'string' ? texte.replace(/\{(nombre|nuits|jours|soirees)\}/g, (_, k) => valeurs[k]) : texte;
}

/**
 * contenu : contenu du guide ; festival : contenu de la destination (evenements, page_lien).
 * Sans programme, le guide est rendu tel quel.
 */
export function guideAuto(contenu, festival) {
  const evs = (festival && Array.isArray(festival.evenements) ? festival.evenements : []).filter(ev => ev && ev.nom && JOUR.test(ev.date || ''));
  if (!evs.length) return contenu;
  const base = String(festival.page_lien || '').split('#')[0];
  const valeurs = {
    nombre: String(evs.length),
    nuits: String(evs.filter(FILTRES.nuit).length),
    jours: String(evs.filter(FILTRES.jour).length),
    soirees: liste(evs.map(ev => `${ev.nom} (${jourLong(ev.date)})`)),
  };
  const carte = ev => ({
    nom: ev.nom, quand: quand(ev), type: ev.type, texte: ev.description || '', photo: ev.photo || '',
    lien: base && /^[\w-]+$/.test(String(ev.id || '')) ? `${base}#soiree-${ev.id}` : base,
  });
  const sections = (contenu.sections || []).map(s => {
    const filtre = FILTRES[s.auto];
    return { ...s, texte: remplacer(s.texte, valeurs), ...(filtre ? { cartes: evs.filter(filtre).map(carte) } : {}) };
  });
  return {
    ...contenu,
    intro: remplacer(contenu.intro, valeurs),
    sections,
    faq: (contenu.faq || []).map(q => ({ ...q, r: remplacer(q.r, valeurs) })),
  };
}

/** Le guide a-t-il besoin du programme de sa destination ? */
export const besoinProgramme = c => !!c && (
  (c.sections || []).some(s => FILTRES[s.auto])
  || [c.intro, ...(c.sections || []).map(s => s.texte), ...(c.faq || []).map(q => q.r)].some(t => typeof t === 'string' && /\{(nombre|nuits|jours|soirees)\}/.test(t)));
