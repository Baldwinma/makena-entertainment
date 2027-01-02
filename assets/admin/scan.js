// Écran « Scan » (accueil et propriétaire) : choisir la soirée, faire entrer un billet (caméra ou code), voir les entrées monter.
// La liste du téléphone répond tout de suite, check-in-ticket confirme derrière ; un doute ou une liste trop vieille : on attend le serveur. Tout texte reçu est inséré comme texte.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { svg } from './ventes-graphes.js';
import { nombre } from './ventes-pieces.js';
import { compter, pousser, echanger, reordonner, onglets, tete } from './mouvement.js';
import { extraireCode, entreesDe, rythme, dateCourte, QUARTS } from './scan-calc.js';
import { ecranResultat, son } from './scan-resultat.js';
import { viseur } from './scan-camera.js';
import { chercher, decider, fusionner, annulerEntree, versLigne, fileEntrees, limiter, memeBillet, refusNonLus } from './scan-direct.js';
export { extraireCode };

etendre({
  sc_titre: ['Scan', 'Scan'], sc_soiree: ['Soirée', 'Event'], sc_choisir: ['Choisir la soirée', 'Choose the event'],
  sc_code: ['Ou taper le code du billet', 'Or type the ticket code'], sc_code_ex: ['Ex. MKN-7KQ2XW9RTD-01', 'E.g. MKN-7KQ2XW9RTD-01'],
  sc_entrer: ['Faire entrer', 'Check in'], sc_verifier: ['Vérifier seulement', 'Check only'],
  sc_ok: ['Entrée', 'Welcome'], sc_valide: ['Valable', 'Valid'], sc_valide_d: ['Pas encore entré', 'Not in yet'],
  sc_deja: ['Déjà scanné', 'Already scanned'], sc_instant: ['Scanné à l’instant', 'Scanned just now'], sc_ilya_min: ['Scanné il y a {n} min', 'Scanned {n} min ago'], sc_ilya_h: ['Scanné il y a {h} h {n}', 'Scanned {h} h {n} min ago'], sc_ilya_j: ['Scanné un autre jour', 'Scanned on another day'],
  sc_d_par: ['Scanné par', 'Scanned by'], sc_d_type: ['Billet', 'Ticket'], sc_d_soiree: ['Soirée', 'Event'], sc_d_achat: ['Acheté le', 'Bought on'], sc_d_mail: ['E-mail', 'Email'], sc_d_code: ['Code', 'Code'],
  sc_refuse: ['Refusé', 'Refused'], sc_mauvais_d: ['Ce billet est pour « {e} ».', 'This ticket is for “{e}”.'],
  sc_inconnu: ['Inconnu', 'Unknown'], sc_introuvable_d: ['Billet introuvable. Vérifiez le code, ou demandez la confirmation d’achat.', 'Ticket not found. Check the code, or ask for the purchase confirmation.'],
  sc_invalide: ['Billet non valable : {s}.', 'Ticket not valid: {s}.'], sc_s_refunded: ['remboursé', 'refunded'], sc_s_cancelled: ['annulé', 'cancelled'],
  sc_err_code: ['Tapez ou scannez un code de billet.', 'Type or scan a ticket code.'], sc_err_soiree: ['Choisissez d’abord la soirée.', 'Choose the event first.'],
  sc_listes: ['Entrées et acheteurs', 'Check-ins and buyers'], sc_recents: ['Dernières entrées', 'Latest check-ins'], sc_choisir_liste: ['Choisissez la soirée en haut : sa liste s’affiche ici.', 'Choose the event above: its list shows here.'], sc_aucun_recent: ['Personne n’est encore entré.', 'Nobody has checked in yet.'],
  sc_participants: ['Acheteurs', 'Buyers'], sc_cherche: ['Rechercher un acheteur', 'Search buyers'], sc_cherche_aide: ['Nom, e-mail ou code', 'Name, email or code'],
  sc_entre: ['Entré', 'In'], sc_pas_entre: ['Pas entré', 'Not in'], sc_eventbrite: ['Eventbrite', 'Eventbrite'], sc_plus: ['{n} premiers sur {t}. Cherchez un nom pour voir les autres.', 'First {n} of {t}. Search a name to see the others.'],
  sc_aucun: ['Aucun acheteur ne correspond.', 'No buyer matches.'], sc_aucune_soiree: ['Aucune soirée à scanner pour le moment.', 'No event to scan right now.'],
  sc_actualiser: ['Actualiser', 'Refresh'], sc_entres: ['{n} entrés sur {t}', '{n} in of {t}'],
  sc_double_d: ['Ce billet vient d’être utilisé à une autre porte. Ne pas laisser entrer.', 'This ticket was just used at another door. Do not let in.'],
  sc_rejete_d: ['Le serveur a refusé ce billet après l’écran vert. Ne pas laisser entrer.', 'The server refused this ticket after the green screen. Do not let in.'],
  sc_attente: ['Réseau coupé : {n} entrée(s) à enregistrer. L’envoi reprend tout seul, gardez cet écran ouvert.', 'Network down: {n} check-in(s) left to save. Sending resumes by itself, keep this screen open.'],
  sc_c_sur: ['entrés sur {t}', 'in, out of {t}'], sc_c_reste: ['{p} %, {r} pas encore entrés', '{p}%, {r} not in yet'], sc_rythme: ['{n} ces 15 min', '{n} in the last 15 min'],
});

const CLE = 'mk-scan-soiree', RECENTS = 10, ACHETEURS = 200, RELECTURE_MS = 60000;
/* suivi des autres portes : toutes les 5 s, plus lent sans scan depuis 10 min ; au-delà de FRAIS_MS sans nouvelles, le serveur décide */
const SUIVI_MS = 5000, REPOS_MS = 10 * 60000, SUIVI_REPOS_MS = 20000, FRAIS_MS = 25000, LECTURE_MS = 8000;
const initiales = n => String(n || '').trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(m => m[0].toUpperCase()).join('') || '·';
const langue = () => (document.documentElement.lang === 'en' ? 'en' : 'fr');
const garder = v => { try { sessionStorage.setItem(CLE, v || ''); } catch { /* rien */ } };
let minuteur = null, enCours = null;

let relecture = null; // relit les entrées de l'écran ouvert, sans rien bouger d'autre
export const relireScan = () => relecture?.();
export function quitterScan() { clearInterval(minuteur); minuteur = null; relecture = null; enCours?.arreter(); enCours = null; }

/** Compteur de la soirée : grand chiffre, quarts d'heure, part des billets entrés. */
function compteurSoiree() {
  const n = el('span', { class: 'vz-gros sc-n', 'data-sc-n': true }), sur = el('p', { 'data-sc-sur': true }), reste = el('small', { 'data-sc-reste': true }), r15 = el('small', { 'data-sc-rythme': true });
  const quarts = Array.from({ length: QUARTS }, () => el('i')), plein = el('i'), jauge = el('span', { class: 'sc-jauge', 'data-sc-jauge': true }, plein), dit = el('p', { class: 'mka-cache', role: 'status' });
  const noeud = el('div', { class: 'sc-cpt', 'data-sc-compte': true, hidden: true }, dit,
    el('div', { 'aria-hidden': 'true' }, n, sur), el('div', { class: 'sc-ryt-b' }, el('div', { class: 'sc-ryt', 'aria-hidden': 'true' }, ...quarts), r15), el('div', { class: 'sc-part' }, jauge, reste));
  function peindre(e, entrees) {
    noeud.hidden = !e;
    if (!e) return;
    const total = e.totalTickets || 0, fait = e.checkedInTickets || 0, pct = total ? Math.min(100, Math.round(fait / total * 100)) : 0;
    compter(n, fait, { format: nombre, cle: 'scan:n:' + e.id });
    sur.textContent = t('sc_c_sur', { t: nombre(total) });
    reste.textContent = t('sc_c_reste', { p: pct, r: nombre(Math.max(0, total - fait)) });
    jauge.dataset.pct = String(pct);
    pousser(plein, 'width', pct + '%', { cle: 'scan:p:' + e.id });
    const phrase = t('sc_entres', { n: nombre(fait), t: nombre(total) });
    if (dit.textContent !== phrase) dit.textContent = phrase;
    const l = rythme(entrees), max = Math.max(1, ...l);
    l.forEach((v, i) => { quarts[i].dataset.n = v; pousser(quarts[i], 'height', v ? Math.max(14, Math.round(100 * v / max)) + '%' : '4px', { cle: `scan:q${i}:${e.id}`, depart: '0%' }); });
    r15.textContent = t('sc_rythme', { n: nombre(l.at(-1)) });
  }
  return { noeud, peindre };
}

export async function afficherScan(main, { fonction, signaler, heure, actif = () => true }, { codeInitial = '' } = {}) {
  quitterScan();
  main.className = 'mka-main mka-main--scan';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('div', { class: 'vz' }, tete(t('sc_titre')), squelette(t('chargement'), 'tuiles')));
  let donnees = { events: [], attendees: [], recentScans: [] }, choisi = null, envoi = false, lecture = 0;
  let suivi = { id: null, depuis: null, a: 0 }, enSuivi = false, dernierScan = Date.now();
  const refus = refusNonLus();
  try { choisi = sessionStorage.getItem(CLE); } catch { /* rien */ }

  const erreurs = Object.fromEntries(['soiree', 'camera', 'code'].map(k => [k, el('p', { class: 'mka-err sc-err', id: 'sc-err-' + k, role: 'alert', 'data-sc-err': k })]));
  const dire = (k, texte = '') => { erreurs[k].textContent = texte; };
  const choix = el('select', { id: 'sc-soiree', 'aria-describedby': 'sc-err-soiree' });
  const code = el('input', { id: 'sc-code', name: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', placeholder: t('sc_code_ex'), 'aria-describedby': 'sc-err-code', value: codeInitial });
  const compteur = compteurSoiree();
  const recents = el('ol', { class: 'sc-liste', role: 'list', 'data-sc-recents': true });
  const cherche = el('input', { id: 'sc-cherche', type: 'search', autocomplete: 'off', placeholder: t('sc_cherche_aide'), 'aria-label': t('sc_cherche') });
  const acheteurs = el('ul', { class: 'sc-liste', role: 'list', 'data-sc-acheteurs': true }), suite = el('p', { class: 'vz-s sc-suite' });

  /* soirée choisie par son identifiant (deux soirées peuvent porter le même nom) ; un ancien choix enregistré par nom est retrouvé */
  const soiree = () => donnees.events.find(e => e.id === choisi) || donnees.events.find(e => e.name === choisi) || null;
  const norme = n => String(n || '').trim().toLowerCase();
  const memeSoiree = (id, nom) => { const e = soiree(); return id ? id === (e ? e.id : choisi) : !!e && norme(nom) === norme(e.name); };

  const vise = () => { if (!alerter() && !cam.allumee()) code.focus(); };
  const resultat = ecranResultat({ surSuivant: vise, surFrappe: () => { code.value = ''; if (!alerter()) code.focus(); } });
  /* refus arrivé après l'écran vert : il passe devant une entrée validée, et attend son tour derrière un autre refus */
  function alerter() {
    const r = refus.premier();
    if (!r || envoi || !resultat.noeud.isConnected || (resultat.ton() && resultat.ton() !== 'ok')) return false;
    const p = preuve({ ticket_code: r.code, checked_in_at: r.le, checked_in_by: r.par, event_name: r.soiree });
    resultat.montrer({ ton: 'erreur', titre: t('sc_refuse'), nom: r.nom, surVu: () => refus.lu(r), ...(r.double ? p : {}),
      lignes: r.double ? [t('sc_double_d'), ...p.lignes] : [t('sc_rejete_d'), r.code] });
    son(false);
    return true;
  }
  const attente = el('p', { class: 'mka-err sc-attente', role: 'status', hidden: true, 'data-sc-attente': true });
  const file = fileEntrees({ envoyer: corps => fonction('check-in-ticket', { methode: 'POST', corps }),
    surAttente: n => { attente.hidden = !n; attente.textContent = n ? t('sc_attente', { n: nombre(n) }) : ''; },
    surRefus: (x, r) => {
      const double = r.status === 'already_checked_in';
      refus.ajouter({ code: x.code, nom: x.nom || r.ticket?.holder_name || '', double, le: r.ticket?.checked_in_at || null, par: r.ticket?.checked_in_by || null, soiree: x.eventName });
      if (!actif()) return;
      if (!double) { donnees = annulerEntree(donnees, x.code, x.eventId, r.status); dessiner(); }
      alerter();
    } });
  const cam = viseur({ actif, lireCode: extraireCode, surErreur: x => dire('camera', x), pret: () => { dire('camera'); return aSoiree(); },
    /* un refus reste affiché jusqu'au geste de l'accueil ; une entrée validée laisse passer le billet suivant */
    surCode: v => { if (envoi || (resultat.ton() && resultat.ton() !== 'ok')) return false; code.value = v; entrer(); return true; } });
  enCours = { arreter: () => { cam.arreter(); file.arreter(); document.removeEventListener('visibilitychange', revenu); resultat.fermer(); } };

  const ligneEntree = x => el('li', { 'data-mv': x.code },
    el('span', { class: 'sc-init', 'data-sc-init': true, 'aria-hidden': 'true', texte: initiales(x.nom || x.code) }),
    el('span', { class: 'sc-qui' }, el('b', { texte: x.nom || x.code }), el('small', { texte: [x.type, x.nom ? x.code : ''].filter(Boolean).join(', ') })),
    el('span', { class: 'sc-h', texte: heureCourte(x.le) }));
  const aujourdhui = iso => new Date(iso).toDateString() === new Date().toDateString();
  const heureCourte = iso => (aujourdhui(iso) ? new Date(iso).toLocaleTimeString(langue() === 'en' ? 'en-US' : 'fr-FR', { hour: '2-digit', minute: '2-digit' }) : heure(iso));

  function dessiner() {
    const e = soiree();
    /* menu refait seulement s'il change : une entrée à une autre porte ne le referme pas sous le doigt */
    const menu = JSON.stringify([e?.id, donnees.events.map(x => [x.id, x.name, x.date])]);
    if (choix.dataset.menu !== menu) { choix.dataset.menu = menu; remplir(choix, el('option', { value: '', texte: t('sc_choisir') }), ...donnees.events.map(x => el('option', { value: x.id, selected: !!e && x.id === e.id, texte: [x.name, dateCourte(x.date, langue())].filter(Boolean).join(', ') }))); }
    const l = entreesDe(donnees, memeSoiree);
    compteur.peindre(e, l);
    reordonner(recents, () => remplir(recents, ...(l.length ? l.slice(0, RECENTS).map(ligneEntree) : [el('li', { class: 'vz-vide', texte: t(choisi || soiree() ? 'sc_aucun_recent' : 'sc_choisir_liste') })])));
    filtrer();
  }
  function filtrer() {
    const q = norme(cherche.value);
    const l = donnees.attendees.filter(a => memeSoiree(a.eventId, a.eventName) && (!q || [a.holderName, a.holderEmail, a.ticketCode].some(v => norme(v).includes(q))));
    remplir(acheteurs, ...(l.length ? l.slice(0, ACHETEURS).map(a => {
      const etat = a.source === 'eventbrite' ? 'eventbrite' : a.checkedIn ? 'entre' : 'pas_entre';
      return el('li', {}, el('span', { class: 'sc-qui' }, el('b', { texte: a.holderName || a.holderEmail || '—' }), el('small', { texte: [a.holderEmail, a.ticketCode].filter(Boolean).join(', ') })), el('span', { class: 'sc-etat', 'data-sc-etat': etat, texte: t('sc_' + etat) }));
    }) : [el('li', { class: 'vz-vide', texte: t(choisi || soiree() ? 'sc_aucun' : 'sc_choisir_liste') })]));
    suite.textContent = l.length > ACHETEURS ? t('sc_plus', { n: nombre(ACHETEURS), t: nombre(l.length) }) : '';
  }

  async function charger(silencieux) {
    const n = ++lecture;
    actualiser.setAttribute('aria-busy', 'true');
    let lu;
    try { lu = await fonction('admin-events'); } catch (e) { if (!silencieux) signaler(e, () => charger(false)); return; } finally { if (n === lecture) actualiser.removeAttribute('aria-busy'); }
    if (n !== lecture) return; /* une entrée ou une lecture plus récente est passée devant : jamais de compteur qui recule à tort */
    /* cette lecture peut être plus ancienne que ce que le téléphone sait déjà : les entrées et refus connus restent */
    const connus = donnees.attendees.filter(a => a.ticketCode && (a.checkedIn || (a.status && a.status !== 'valid'))).map(versLigne);
    donnees = fusionner({ events: [], attendees: [], recentScans: [], ...lu }, connus, choisi);
    const e = soiree();
    choisi = e ? e.id : donnees.events.length === 1 ? donnees.events[0].id : null;
    dessiner();
  }
  /** Ce qui a changé pour la soirée choisie (toute la soirée la première fois). Garde aussi le serveur réveillé. */
  async function suivre() {
    const id = choisi, depuis = suivi.id === id ? suivi.depuis : null;
    if (!id || enSuivi || document.visibilityState !== 'visible' || !actif()) return;
    enSuivi = true;
    const parti = Date.now();
    try {
      const r = await limiter(fonction('check-in-ticket', { query: `?eventId=${encodeURIComponent(id)}${depuis ? '&depuis=' + encodeURIComponent(depuis) : ''}` }), LECTURE_MS);
      if (id !== choisi || !Array.isArray(r.billets)) return;
      suivi = { id, depuis: r.a, a: parti };
      const avant = donnees; donnees = fusionner(donnees, r.billets, id);
      if (donnees !== avant) dessiner();
    } catch { /* liste trop vieille au bout de FRAIS_MS : le scan redemande au serveur, qui dit la panne */
    } finally { enSuivi = false; if (id !== choisi) suivre(); }
  }
  const frais = () => suivi.id === choisi && Date.now() - suivi.a < FRAIS_MS;
  const rythmeSuivi = () => (Date.now() - dernierScan < REPOS_MS ? SUIVI_MS : SUIVI_REPOS_MS);
  function revenu() { if (document.visibilityState === 'visible') { suivre(); file.reprendre(); } }

  const infos = b => ({ nom: b?.holder_name || '', lignes: [donnees.attendees.find(a => a.ticketCode && a.ticketCode === b?.ticket_code)?.tierName, b?.holder_email, b?.ticket_code] });
  /** De quoi répondre à quelqu'un qui conteste : l'heure du scan en grand, depuis quand, par qui, et le billet. */
  function preuve(b) {
    const a = donnees.attendees.find(x => x.ticketCode && x.ticketCode === b?.ticket_code), le = b?.checked_in_at || a?.checkedInAt, loc = langue() === 'en' ? 'en-US' : 'fr-FR';
    const jour = (iso, o) => new Date(iso).toLocaleDateString(loc, { day: 'numeric', month: 'long', ...o }), h = le ? new Date(le).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }) : '';
    const min = le ? Math.max(0, Math.floor((Date.now() - new Date(le)) / 60000)) : 0;
    return { grand: !le ? null : aujourdhui(le) ? h : `${jour(le)}, ${h}`,
      lignes: [!le ? null : min < 1 ? t('sc_instant') : min < 60 ? t('sc_ilya_min', { n: min }) : min < 1440 ? t('sc_ilya_h', { h: Math.floor(min / 60), n: String(min % 60).padStart(2, '0') }) : t('sc_ilya_j')],
      details: [[t('sc_d_par'), b?.checked_in_by || a?.checkedInBy], [t('sc_d_soiree'), b?.event_name || a?.eventName || soiree()?.name], [t('sc_d_type'), a?.tierName], [t('sc_d_achat'), a?.purchasedAt ? jour(a.purchasedAt, { year: 'numeric' }) : ''], [t('sc_d_mail'), b?.holder_email || a?.holderEmail], [t('sc_d_code'), b?.ticket_code]] };
  }
  function refuser(c, statut) {
    const i = infos(c.ticket), mot = 'sc_s_' + c.status;
    if (c.status === 'already_checked_in') return resultat.montrer({ ton: 'attention', titre: t('sc_deja'), nom: i.nom, ...preuve(c.ticket) });
    if (c.status === 'wrong_event') return resultat.montrer({ ton: 'erreur', titre: t('sc_refuse'), nom: i.nom, lignes: [t('sc_mauvais_d', { e: c.ticket?.event_name || '' }), ...i.lignes] });
    if (c.status === 'not_found') return resultat.montrer({ ton: 'erreur', titre: t('sc_inconnu'), lignes: [t('sc_introuvable_d'), extraireCode(code.value)] });
    resultat.montrer({ ton: 'erreur', titre: t('sc_refuse'), nom: i.nom, lignes: [t('sc_invalide', { s: ['refunded', 'cancelled'].includes(c.status) ? t(mot) : c.status || statut }), ...i.lignes] });
  }

  function aSoiree() {
    dire('soiree', choisi ? '' : t('sc_err_soiree'));
    if (!choisi) choix.focus();
    return !!choisi;
  }
  function pret() {
    const v = extraireCode(code.value);
    code.value = v; dire('code');
    if (!aSoiree()) return null;
    if (!v) { dire('code', t('sc_err_code')); code.focus(); return null; }
    return v;
  }
  /* pendant la question au serveur, plus aucun ancien résultat à l'écran */
  async function demander(faire, encore) {
    if (envoi) return;
    envoi = true; resultat.fermer(); btEntrer.disabled = btVerifier.disabled = true; cam.attendre(true);
    try { await faire(); } catch (e) {
      if (e.statut === 404 || e.statut === 409) { refuser(e.corps || {}, e.statut); son(false); } else signaler(e, encore);
    } finally { envoi = false; btEntrer.disabled = btVerifier.disabled = false; cam.attendre(false); alerter(); }
  }
  const noterEntree = ligne => { donnees = fusionner(donnees, [{ status: 'valid', checked_in_at: new Date().toISOString(), ...ligne, checked_in: true, event_id: choisi }], choisi); code.value = ''; dessiner(); };
  function entrer() {
    const v = pret();
    if (!v || envoi) return;
    dernierScan = Date.now();
    /* déjà passé ici, pas encore enregistré (coupure) : le serveur ne le sait pas, le téléphone si */
    const passe = file.codes().find(x => x.eventId === choisi && memeBillet(x.code, v));
    if (passe) { refuser({ status: 'already_checked_in', ticket: { ticket_code: passe.code, holder_name: passe.nom, checked_in_at: new Date(passe.le).toISOString(), checked_in_by: donnees.admin?.username } }); son(false); return; }
    const a = frais() ? chercher(donnees.attendees, v, choisi) : null, verdict = decider(a, choisi);
    if (verdict) return repondre(a, verdict);
    return demander(async () => {
      const d = await fonction('check-in-ticket', { methode: 'POST', corps: { ticket: v, eventId: choisi, eventName: soiree()?.name || '' } });
      resultat.montrer({ ton: 'ok', titre: t('sc_ok'), ...infos(d.ticket) }); son(true);
      noterEntree({ ...d.ticket, ticket_code: d.ticket?.ticket_code || v });
    }, entrer);
  }
  /** Réponse immédiate : l'écran d'abord, puis le serveur, seul à valider vraiment (un billet n'entre qu'une fois). */
  function repondre(a, verdict) {
    const l = { ...versLigne(a), event_name: a.eventName };
    if (verdict !== 'ok') { refuser({ status: verdict, ticket: l }); son(false); return; }
    resultat.montrer({ ton: 'ok', titre: t('sc_ok'), ...infos(l) }); son(true);
    file.ajouter({ code: a.ticketCode, nom: a.holderName || '', eventId: choisi, eventName: soiree()?.name || '' });
    noterEntree({ ...l, checked_in_at: new Date().toISOString(), checked_in_by: donnees.admin?.username });
  }
  function verifier() {
    const v = pret();
    return v && demander(async () => {
      const d = await fonction('validate-ticket', { query: `?ticket=${encodeURIComponent(v)}&eventId=${encodeURIComponent(choisi)}&eventName=${encodeURIComponent(soiree()?.name || '')}` });
      if (d.status === 'already_checked_in' || !d.valid) return refuser(d);
      const i = infos(d.ticket);
      resultat.montrer({ ton: 'info', titre: t('sc_valide'), nom: i.nom, lignes: [t('sc_valide_d'), ...i.lignes], action: { texte: t('sc_entrer'), faire: entrer } });
    }, verifier);
  }

  const actualiser = el('button', { type: 'button', class: 'vz-rond sc-actu', 'data-sc-actualiser': true, 'aria-label': t('sc_actualiser'), onclick: () => charger(false) },
    svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: 'M20 11a8 8 0 1 0-2.3 6M20 5v6h-6' })));
  const btEntrer = el('button', { type: 'submit', class: 'vz-bt vz-bt--plein', 'data-sc-entrer': true, texte: t('sc_entrer') });
  const btVerifier = el('button', { type: 'button', class: 'vz-bt', 'data-sc-verifier': true, texte: t('sc_verifier'), onclick: verifier });
  const form = el('form', { class: 'sc-form', novalidate: true }, el('div', { class: 'mka-champ' }, el('label', { for: 'sc-code', texte: t('sc_code') }), code), erreurs.code, el('div', { class: 'sc-actes' }, btVerifier, btEntrer));
  form.addEventListener('submit', ev => { ev.preventDefault(); entrer(); });
  code.addEventListener('input', () => dire('code'));
  cherche.addEventListener('input', filtrer);
  choix.addEventListener('change', () => { choisi = choix.value || null; garder(choisi); dire('soiree'); dessiner(); suivre(); });

  await charger(false);
  if (!actif()) return;
  main.removeAttribute('aria-busy');
  const vueR = el('div', {}, recents), vueA = el('div', { hidden: true }, cherche, acheteurs, suite), vue = el('div', { id: 'sc-vue', role: 'tabpanel' }, vueR, vueA);
  const barre = onglets({ titre: t('sc_listes'), panneau: 'sc-vue', attr: 'data-sc-onglet', actif: 'recents', liste: [{ cle: 'recents', nom: t('sc_recents') }, { cle: 'acheteurs', nom: t('sc_participants') }],
    surChoix: (c, sens) => { vueR.hidden = c !== 'recents'; vueA.hidden = c === 'recents'; echanger(vue, sens, vueR, vueA); } });
  remplir(main, el('div', { class: 'vz sc' }, tete(t('sc_titre'), actualiser),
    el('div', { class: 'sc-poste' },
      el('div', {}, el('div', { class: 'mka-champ' }, el('label', { class: 'mka-cache', for: 'sc-soiree', texte: t('sc_soiree') }), choix), erreurs.soiree,
        donnees.events.length ? null : el('p', { class: 'vz-vide', texte: t('sc_aucune_soiree') }),
        compteur.noeud, attente, ...cam.noeuds, erreurs.camera, form),
      el('div', { class: 'sc-cote' }, barre, vue)), resultat.noeud));
  if (codeInitial && choisi) verifier();
  relecture = () => charger(true);
  /* entrées laissées par une coupure, écran refermé entre-temps : elles comptent et repartent */
  for (const x of file.codes()) donnees = fusionner(donnees, [{ ticket_code: x.code, event_id: x.eventId, holder_name: x.nom, checked_in: true, checked_in_at: new Date(x.le).toISOString() }], x.eventId);
  if (file.codes().length) { dessiner(); file.reprendre(); }
  document.addEventListener('visibilitychange', revenu);
  alerter();
  suivre();
  let relu = Date.now();
  minuteur = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (Date.now() - relu >= RELECTURE_MS && !envoi) { relu = Date.now(); charger(true); }
    if (Date.now() - suivi.a >= rythmeSuivi() - 500) suivre();
  }, SUIVI_MS);
}
