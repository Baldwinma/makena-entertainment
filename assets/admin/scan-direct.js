// Scan immédiat : réponse trouvée dans la liste déjà sur le téléphone, mise à jour légère de cette liste,
// et file des entrées à confirmer au serveur (gardée sur l'appareil : une coupure n'en perd aucune).
const VIP = /^MKN-[A-Z0-9]{6,12}-V$/;
const CLE = 'mk-scan-attente', CLE_REFUS = 'mk-scan-refus', REESSAI_MS = 3000, ENVOI_MS = 10000;
const REFUS = new Set([400, 404, 409]);

/** Billet de la liste pour un code lu ; QR VIP (…-V) : sa ligne de la soirée choisie. null : le serveur sait mieux. */
export function chercher(attendees, code, soireeId) {
  if (!VIP.test(code)) return attendees.find(a => a.ticketCode === code) || null;
  const l = attendees.filter(a => a.eventId === soireeId && a.ticketCode?.startsWith(code));
  return l.find(a => a.status === 'valid') || l[0] || null;
}

/** 'ok', ou le refus du serveur ('wrong_event', 'already_checked_in', 'refunded'…) ; null : un doute, demander au serveur. */
export function decider(a, soireeId) {
  if (!a || a.sansId || !a.eventId || !a.status) return null;
  if (a.eventId !== soireeId) return 'wrong_event';
  if (a.status !== 'valid') return a.status;
  return a.checkedIn ? 'already_checked_in' : 'ok';
}

/** Ligne du serveur depuis un billet de la liste : sert à remettre les entrées connues sur une liste relue plus ancienne. */
export const versLigne = a => ({ ticket_code: a.ticketCode, event_id: a.eventId, status: a.status, checked_in: !!a.checkedIn, checked_in_at: a.checkedInAt, checked_in_by: a.checkedInBy, holder_name: a.holderName, holder_email: a.holderEmail, ticket_tier_name: a.tierName });

/** Liste + lignes du serveur : entrées comptées une seule fois, jamais annulées ; billets neufs ajoutés.
 *  Rend le même objet si rien n'a changé (rien à redessiner). */
export function fusionner(donnees, lignes, soireeId) {
  const restent = new Map(lignes.filter(l => l.ticket_code).map(l => [l.ticket_code, l])), plus = new Map();
  const compte = (id, entres, total = 0) => { const p = plus.get(id) || { entres: 0, total: 0 }; plus.set(id, { entres: p.entres + entres, total: p.total + total }); };
  let change = false;
  const attendees = donnees.attendees.map(a => {
    const l = a.ticketCode && restent.get(a.ticketCode);
    if (!l) return a;
    restent.delete(a.ticketCode);
    const entre = !!l.checked_in && !a.checkedIn, status = l.status || a.status;
    if (!entre && status === a.status) return a;
    change = true;
    if (entre) compte(a.eventId || l.event_id || soireeId, 1);
    return { ...a, status, ...(entre ? { checkedIn: true, checkedInAt: l.checked_in_at || new Date().toISOString(), checkedInBy: l.checked_in_by || null } : {}) };
  });
  const neufs = [...restent.values()].map(l => {
    const id = l.event_id || soireeId;
    compte(id, l.checked_in ? 1 : 0, 1);
    return { ticketCode: l.ticket_code, eventId: id, eventName: donnees.events.find(e => e.id === id)?.name || '', holderName: l.holder_name || '', holderEmail: l.holder_email || '',
      tierName: l.ticket_tier_name || '', status: l.status || 'valid', checkedIn: !!l.checked_in, checkedInAt: l.checked_in ? l.checked_in_at || new Date().toISOString() : null, checkedInBy: l.checked_in_by || null, source: 'makena' };
  });
  if (!change && !neufs.length) return donnees;
  return { ...donnees, attendees: [...neufs, ...attendees],
    events: donnees.events.map(e => { const p = plus.get(e.id); return p ? { ...e, checkedInTickets: (e.checkedInTickets || 0) + p.entres, totalTickets: (e.totalTickets || 0) + p.total } : e; }) };
}

/** Entrée affichée puis refusée par le serveur (remboursé, introuvable…) : elle ne compte plus. */
export function annulerEntree(donnees, code, soireeId, status) {
  if (!donnees.attendees.some(a => a.ticketCode === code && a.checkedIn)) return donnees;
  return { ...donnees, attendees: donnees.attendees.map(a => (a.ticketCode === code ? { ...a, checkedIn: false, checkedInAt: null, status: status || a.status } : a)),
    events: donnees.events.map(e => (e.id === soireeId ? { ...e, checkedInTickets: Math.max(0, (e.checkedInTickets || 0) - 1) } : e)) };
}

/** Réseau qui traîne sans répondre : au-delà du délai, c'est une panne (statut 0). */
export const limiter = (promesse, ms) => { let m; return Promise.race([promesse, new Promise((_, ko) => { m = setTimeout(() => ko(Object.assign(new Error('delai'), { statut: 0 })), ms); })]).finally(() => clearTimeout(m)); };

const lire = (cle = CLE) => { try { const l = JSON.parse(localStorage.getItem(cle) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };

/** Le code lu désigne-t-il ce billet ? (un QR VIP …-V désigne sa ligne …-V07) */
export const memeBillet = (code, lu) => code === lu || (VIP.test(lu) && code.startsWith(lu));

/** Refus arrivés après l'écran vert : gardés sur l'appareil tant que personne ne les a lus. */
export function refusNonLus() {
  let liste = lire(CLE_REFUS);
  const noter = () => { try { localStorage.setItem(CLE_REFUS, JSON.stringify(liste)); } catch { /* stockage plein : gardés en mémoire */ } };
  return { premier: () => liste[0] || null, ajouter(r) { liste = [...liste, r]; noter(); }, lu(r) { liste = liste.filter(x => x !== r); noter(); } };
}

/** File des entrées à confirmer. envoyer(corps) → promesse ; surRefus(entrée, réponse) ; surAttente(n) : n entrées bloquées par une coupure. */
export function fileEntrees({ envoyer, surRefus, surAttente, delai = ENVOI_MS }) {
  let liste = lire().map(x => ({ ...x, essais: Math.max(1, x.essais || 0) })), minuterie = 0, fini = false;
  const enVol = new Set();
  const noter = () => {
    try { localStorage.setItem(CLE, JSON.stringify(liste)); } catch { /* stockage plein : la file reste en mémoire */ }
    surAttente(liste.filter(x => x.essais).length);
  };
  async function partir(x) {
    if (enVol.has(x.code)) return;
    enVol.add(x.code);
    const corps = { ticket: x.code, eventId: x.eventId, eventName: x.eventName, marque: x.marque, ...(x.essais ? { reprise: Date.now() - x.le } : {}) };
    try {
      await limiter(envoyer(corps), delai);
      liste = liste.filter(y => y.code !== x.code);
    } catch (e) {
      if (REFUS.has(e.statut)) { liste = liste.filter(y => y.code !== x.code); surRefus(x, e.corps || {}); }
      else { liste = liste.map(y => (y.code === x.code ? { ...y, essais: y.essais + 1 } : y)); clearTimeout(minuterie); if (!fini) minuterie = setTimeout(reprendre, REESSAI_MS); }
    } finally { enVol.delete(x.code); if (!fini) noter(); }
  }
  const reprendre = () => { if (!fini) liste.forEach(x => { partir(x); }); };
  const revenu = () => reprendre();
  addEventListener('online', revenu);
  return {
    ajouter(x) { const n = { ...x, le: Date.now(), marque: 1 + Math.floor(Math.random() * 999), essais: 0 }; liste = [...liste.filter(y => y.code !== x.code), n]; noter(); partir(n); },
    reprendre, codes: () => liste,
    arreter() { fini = true; clearTimeout(minuterie); removeEventListener('online', revenu); },
  };
}
