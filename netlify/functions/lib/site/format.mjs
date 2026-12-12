// Dates et heures affichées en anglais (site en anglais ; la version française viendra par la langue).
export const MOIS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MOIS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const JOURS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const JOURS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** « Thursday, September 3, 2026 ». */
export const dateLongue = iso => { const t = jour(iso); return `${JOURS_LONG[t.js]}, ${MOIS_LONG[t.m - 1]} ${t.j}, ${t.a}`; };

export const jour = iso => {
  const [a, m, j] = String(iso).split('-').map(Number);
  return { a, m, j, js: (new Date(Date.UTC(a, m - 1, j)).getUTCDay() + 6) % 7 };
};

/** « Jun 5–13, 2027 » ou « Jun 30 – Jul 6, 2026 ». */
export function periode(debut, fin) {
  const a = jour(debut), b = jour(fin || debut);
  if (a.m === b.m && a.a === b.a) return a.j === b.j ? `${MOIS[a.m - 1]} ${a.j}, ${a.a}` : `${MOIS[a.m - 1]} ${a.j}–${b.j}, ${b.a}`;
  return `${MOIS[a.m - 1]} ${a.j} – ${MOIS[b.m - 1]} ${b.j}, ${b.a}`;
}

/** « 22:00 » → « 10 PM », « 22:30 » → « 10:30 PM ». */
export function heure(h) {
  const [hh, mm] = String(h).split(':').map(Number);
  const suf = hh < 12 ? 'AM' : 'PM', h12 = hh % 12 || 12;
  return mm === 0 ? `${h12} ${suf}` : `${h12}:${String(mm).padStart(2, '0')} ${suf}`;
}

export const horaire = ev => (ev.debut ? heure(ev.debut) + (ev.fin ? ' – ' + heure(ev.fin) : '') : '');

/** Sans l'année : « May 14–17 », « Jul 29 – Aug 2 », « Jun 5 ». */
export function periodeCourte(debut, fin) {
  const a = jour(debut), b = jour(fin || debut);
  if (a.m === b.m && a.a === b.a) return a.j === b.j ? `${MOIS[a.m - 1]} ${a.j}` : `${MOIS[a.m - 1]} ${a.j}–${b.j}`;
  return `${MOIS[a.m - 1]} ${a.j} – ${MOIS[b.m - 1]} ${b.j}`;
}

/** Montant en centimes → « €15 », « $25 », « €12.50 » (devise du catalogue). */
export function prixBillet(centimes, devise = 'usd') {
  const s = { eur: '€', usd: '$', gbp: '£' }[String(devise).toLowerCase()] || '';
  const v = Number(centimes) / 100;
  const n = Number.isInteger(v) ? String(v) : v.toFixed(2);
  return s ? s + n : `${n} ${String(devise).toUpperCase()}`;
}

/* Fuseau d'un lieu d'après son nom (ville, pays, titre) : Portugal et Royaume-Uni, France et Allemagne, sinon côte Est des États-Unis. */
const FUSEAUX = [[/portug|portim|afronation|algarve|lisbo|carvoeiro|london|londres/i, 'Europe/Lisbon'], [/paris|france|berlin|german/i, 'Europe/Paris']];
/** Instant d'un début (« 2027-06-05 », « 22:00 ») à l'heure du lieu, décalage compris : le compte à rebours est le même pour tous. */
export function instant(date, heure, ...indices) {
  const h = /^\d{2}:\d{2}$/.test(heure || '') ? heure : '00:00';
  const midi = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(midi.getTime())) return `${date}T${h}:00`;
  const texte = indices.filter(Boolean).join(' ');
  const fuseau = (FUSEAUX.find(([re]) => re.test(texte)) || [null, 'America/New_York'])[1];
  const m = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(new Intl.DateTimeFormat('en-US', { timeZone: fuseau, timeZoneName: 'shortOffset' }).format(midi));
  return `${date}T${h}:00${m ? `${m[1]}${m[2].padStart(2, '0')}:${m[3] || '00'}` : '+00:00'}`;
}
