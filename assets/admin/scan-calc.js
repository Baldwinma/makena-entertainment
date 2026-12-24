// Scan : calculs purs (code lu, entrées d'une soirée, rythme par quart d'heure, date courte).
const QUART = 15 * 60000;
export const QUARTS = 8;

/** Code du billet depuis un code tapé ou un lien de QR (?ticket=). */
export function extraireCode(v) {
  const s = String(v || '').trim();
  try { return (new URL(s).searchParams.get('ticket') || s).trim().toUpperCase(); } catch { return s.toUpperCase(); }
}

/** Entrées d'une soirée, la plus récente d'abord : acheteurs entrés + derniers scans, un billet compté une fois. */
export function entreesDe({ attendees = [], recentScans = [] }, estLa) {
  const m = new Map();
  for (const a of attendees) if (a.checkedIn && a.checkedInAt && estLa(a.eventId, a.eventName)) m.set(a.ticketCode, { code: a.ticketCode, nom: a.holderName || '', type: a.tierName || '', le: a.checkedInAt });
  for (const x of recentScans) if (x.checked_in_at && estLa(x.event_id, x.event_name)) m.set(x.ticket_code, { type: '', ...m.get(x.ticket_code), code: x.ticket_code, nom: x.holder_name || '', le: x.checked_in_at });
  return [...m.values()].sort((a, b) => new Date(b.le) - new Date(a.le));
}

/** Entrées par quart d'heure glissant, du plus ancien au plus récent ; la dernière case = les 15 dernières minutes. */
export function rythme(entrees, maintenant = Date.now()) {
  const l = Array(QUARTS).fill(0);
  for (const e of entrees) {
    const age = Math.max(0, maintenant - new Date(e.le).getTime());
    const i = age <= QUART ? 0 : Math.ceil(age / QUART) - 1;
    if (i < QUARTS) l[QUARTS - 1 - i] += 1;
  }
  return l;
}

/** « June 5, 2027 » → « 5 juin » ; une date qui ne se lit pas reste telle quelle. */
export function dateCourte(texte, langue = 'fr') {
  const d = /^[A-Z][a-z]+ \d{1,2}, \d{4}$/.test(String(texte || '').trim()) ? new Date(texte + ' 12:00 UTC') : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(langue === 'en' ? 'en-US' : 'fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }) : String(texte || '');
}
