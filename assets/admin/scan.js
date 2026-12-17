// Écran « Scan » (accueil et propriétaire) : choisir la soirée, faire entrer un billet (caméra ou code), voir les entrées.
// Appelle sans les changer admin-events, validate-ticket et check-in-ticket. Tout texte reçu est inséré comme texte.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { nombre } from './apercu.js';

etendre({
  scan: ['Scan', 'Scan'],
  sc_titre: ['Scan des billets', 'Ticket scan'],
  sc_intro: ['Choisissez la soirée, puis scannez chaque billet à l’entrée.', 'Choose the event, then scan each ticket at the door.'],
  sc_soiree: ['Soirée', 'Event'], sc_choisir: ['Choisir la soirée', 'Choose the event'],
  sc_entres: ['{n} entrés sur {t}', '{n} in of {t}'],
  sc_code: ['Code du billet', 'Ticket code'], sc_code_aide: ['Ex. MKN-7KQ2XW9RTD-01, ou le lien du QR code.', 'E.g. MKN-7KQ2XW9RTD-01, or the QR code link.'],
  sc_entrer: ['Faire entrer', 'Check in'], sc_verifier: ['Vérifier sans faire entrer', 'Check without letting in'],
  sc_camera: ['Scanner avec la caméra', 'Scan with the camera'], sc_camera_stop: ['Arrêter la caméra', 'Stop the camera'],
  sc_camera_err: ['Caméra indisponible. Autorisez la caméra dans le navigateur, ou tapez le code.', 'Camera unavailable. Allow the camera in the browser, or type the code.'],
  sc_ok: ['Entrée validée', 'Checked in'], sc_valide: ['Billet valable, pas encore entré', 'Valid ticket, not yet in'],
  sc_deja: ['Déjà entré', 'Already checked in'], sc_deja_le: ['Entré le {d}', 'Checked in on {d}'],
  sc_mauvais: ['Billet d’une autre soirée', 'Ticket for another event'], sc_mauvais_d: ['Ce billet est pour « {e} ».', 'This ticket is for “{e}”.'],
  sc_introuvable: ['Billet introuvable', 'Ticket not found'], sc_introuvable_d: ['Vérifiez le code, ou demandez la confirmation d’achat.', 'Check the code, or ask for the purchase confirmation.'],
  sc_invalide: ['Billet non valable ({s})', 'Ticket not valid ({s})'],
  sc_err_code: ['Tapez ou scannez un code de billet.', 'Type or scan a ticket code.'],
  sc_err_soiree: ['Choisissez d’abord la soirée.', 'Choose the event first.'],
  sc_recents: ['Dernières entrées', 'Latest check-ins'], sc_aucun_recent: ['Personne n’est encore entré.', 'Nobody has checked in yet.'],
  sc_participants: ['Acheteurs', 'Buyers'], sc_cherche: ['Rechercher un acheteur', 'Search buyers'], sc_cherche_aide: ['Nom, e-mail ou code', 'Name, email or code'],
  sc_entre: ['Entré', 'In'], sc_pas_entre: ['Pas entré', 'Not in'], sc_eventbrite: ['Eventbrite', 'Eventbrite'],
  sc_aucun: ['Aucun acheteur ne correspond.', 'No buyer matches.'], sc_aucune_soiree: ['Aucune soirée à scanner pour le moment.', 'No event to scan right now.'],
  sc_actualiser: ['Actualiser', 'Refresh'],
  sc_c_sur: ['entrés sur {t} billets', 'in, out of {t} tickets'], sc_c_reste: ['{r} pas encore entrés', '{r} not in yet'],
  sc_rythme: ['{n} entrées sur les 15 dernières minutes', '{n} check-ins in the last 15 minutes'], sc_rythme_1: ['1 entrée sur les 15 dernières minutes', '1 check-in in the last 15 minutes'],
  sc_rythme_0: ['Aucune entrée sur les 15 dernières minutes', 'No check-in in the last 15 minutes'],
});

const CLE = 'mk-scan-soiree';
const SVG = 'http://www.w3.org/2000/svg';
const RAYON = 52, TOUR = 2 * Math.PI * RAYON;
const QUART_HEURE = 15 * 60000;
const ICONES = { ok: 'M8 16.5l5 5L24 10.5', erreur: 'M10 10l12 12M22 10L10 22', attention: 'M16 8v10M16 23v.5', info: 'M16 14v9M16 9v.5' };
const svg = (tag, attrs = {}, ...enfants) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...enfants); return e; };
/** Grande icône du résultat (dessinée, pas une police) : coche, croix, point d'exclamation ou i. */
const icone = ton => el('span', { class: 'ad-sc-icone', 'data-sc-icone': ton, 'aria-hidden': 'true' },
  svg('svg', { viewBox: '0 0 32 32', width: '32', height: '32' }, svg('path', { d: ICONES[ton] || ICONES.info, fill: 'none', stroke: 'currentColor', 'stroke-width': '3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
const initiales = n => String(n || '').trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(m => m[0].toUpperCase()).join('') || '·';
const MEME_CODE_MS = 3500;
let minuteur = null, camera = null, enCours = false, dernier = { code: '', a: 0 };

/** Code du billet depuis un code tapé ou un lien de QR (?ticket=). */
export function extraireCode(v) {
  const s = String(v || '').trim();
  try { return (new URL(s).searchParams.get('ticket') || s).trim().toUpperCase(); } catch { return s.toUpperCase(); }
}

function son(ok) {
  try {
    const c = new (window.AudioContext || window.webkitAudioContext)(), d = c.currentTime;
    (ok ? [523.25, 659.25, 783.99] : [180, 180]).forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain(), at = d + i * (ok ? 0.13 : 0.22);
      o.type = ok ? 'sine' : 'sawtooth'; o.frequency.value = f; o.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(0.001, at); g.gain.linearRampToValueAtTime(0.25, at + 0.03); g.gain.exponentialRampToValueAtTime(0.001, at + 0.25);
      o.start(at); o.stop(at + 0.26);
    });
    navigator.vibrate?.(ok ? 80 : [120, 80, 120]);
  } catch { /* son indisponible : l'écran suffit */ }
}

async function arreterCamera() {
  const c = camera; camera = null;
  if (c) { try { await c.stop(); c.clear(); } catch { /* déjà arrêtée */ } }
}
export function quitterScan() { clearInterval(minuteur); minuteur = null; arreterCamera(); }

function chargerBibliotheque() {
  if (window.__Html5QrcodeLibrary__) return Promise.resolve(window.__Html5QrcodeLibrary__.Html5Qrcode);
  return new Promise((ok, ko) => {
    const s = el('script', { src: '/assets/admin/vendor/html5-qrcode.min.js' });
    s.onload = () => ok(window.__Html5QrcodeLibrary__.Html5Qrcode); s.onerror = ko;
    document.head.append(s);
  });
}

export async function afficherScan(main, { fonction, signaler, heure, actif = () => true }, { codeInitial = '' } = {}) {
  quitterScan();
  main.className = 'ad-main ad-main--scan';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('h1', { texte: t('sc_titre') }), el('p', { class: 'ad-sous', texte: t('chargement') }));
  let donnees = { events: [], attendees: [], recentScans: [] };
  let choisi = null;
  try { choisi = sessionStorage.getItem(CLE); } catch { /* rien */ }

  const choix = el('select', { id: 'sc-soiree' });
  /* compteur de la soirée choisie, dans le poste : anneau de progression et gros chiffre lisible de loin */
  const compteur = el('p', { class: 'ad-sc-compte', 'data-sc-compte': true, 'aria-live': 'polite', hidden: true });
  let dejaVu = '';
  const arc = svg('circle', { class: 'ad-sc-arc', cx: '60', cy: '60', r: String(RAYON), 'stroke-dasharray': TOUR.toFixed(1), 'stroke-dashoffset': TOUR.toFixed(1) });
  const anneau = el('span', { class: 'ad-sc-anneau', 'data-sc-anneau': true, 'data-pct': '0', 'aria-hidden': 'true' },
    svg('svg', { viewBox: '0 0 120 120' }, svg('circle', { class: 'ad-sc-piste', cx: '60', cy: '60', r: String(RAYON) }), arc),
    el('span', { class: 'ad-sc-pct' }));
  const rythme = el('p', { class: 'ad-sc-rythme', 'data-sc-rythme': true, 'aria-live': 'off' });
  const code = el('input', { id: 'sc-code', name: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', 'aria-describedby': 'sc-code-aide', value: codeInitial });
  const resultat = el('div', { class: 'ad-sc-res', 'data-sc-resultat': true, role: 'status', 'aria-live': 'assertive', hidden: true });
  const zoneCamera = el('div', { id: 'sc-camera', class: 'ad-sc-camera', hidden: true });
  /* viseur : coins et ligne de balayage posés sur l'image de la caméra */
  const viseur = el('div', { class: 'ad-sc-viseur', hidden: true }, zoneCamera, el('span', { class: 'ad-sc-coins', 'aria-hidden': 'true' }), el('span', { class: 'ad-sc-ligne', 'aria-hidden': 'true' }));
  const btCamera = el('button', { type: 'button', class: 'ad-bt ad-bt--plein', 'data-sc-camera': true, 'aria-pressed': 'false', texte: t('sc_camera') });
  const recents = el('ol', { class: 'ad-sc-liste', 'data-sc-recents': true });
  const cherche = el('input', { id: 'sc-cherche', type: 'search', autocomplete: 'off', placeholder: t('sc_cherche_aide') });
  const acheteurs = el('ul', { class: 'ad-sc-liste', 'data-sc-acheteurs': true });

  /* soirée choisie par son identifiant (deux soirées peuvent porter le même nom) ; un ancien choix enregistré par nom est retrouvé */
  const soiree = () => donnees.events.find(e => e.id === choisi) || donnees.events.find(e => e.name === choisi) || null;
  const norme = n => String(n || '').trim().toLowerCase();
  const memeSoiree = (id, nom) => { const e = soiree(); return id ? id === (e ? e.id : choisi) : !!e && norme(nom) === norme(e.name); };

  function montrer(ton, titre, lignes = []) {
    resultat.hidden = false;
    resultat.className = 'ad-sc-res ad-sc-res--' + ton;
    remplir(resultat, icone(ton), el('div', { class: 'ad-sc-res-c' }, el('p', { class: 'ad-sc-res-t', texte: titre }), ...lignes.filter(Boolean).map(l => el('p', { texte: l }))));
    /* rejouer l'apparition à chaque scan, même quand le ton ne change pas */
    resultat.classList.remove('ad-sc-res--neuf'); void resultat.offsetWidth; resultat.classList.add('ad-sc-res--neuf');
  }
  const billet = b => (b ? [b.holder_name || null, b.holder_email || null, b.ticket_code || null] : []);

  function dessiner() {
    const e = soiree();
    remplir(choix, el('option', { value: '', texte: t('sc_choisir') }), ...donnees.events.map(x => el('option', { value: x.id, selected: !!e && x.id === e.id, texte: [x.name, x.date].filter(Boolean).join(' · ') })));
    compteur.hidden = !e;
    const cle = e ? `${e.name}:${e.checkedInTickets}:${e.totalTickets}` : '';
    if (cle !== dejaVu) {
      dejaVu = cle;
      const pct = e && e.totalTickets ? Math.round((e.checkedInTickets / e.totalTickets) * 100) : 0;
      const borne = Math.min(100, pct);
      anneau.dataset.pct = String(borne);
      arc.setAttribute('stroke-dashoffset', (TOUR * (1 - borne / 100)).toFixed(1));
      anneau.querySelector('.ad-sc-pct').textContent = borne + ' %';
      remplir(compteur, e ? [anneau, el('span', { class: 'ad-sc-c' }, el('span', { class: 'ad-sc-n', texte: nombre(e.checkedInTickets) }),
        el('span', { texte: t('sc_c_sur', { t: nombre(e.totalTickets) }) }),
        el('span', { class: 'ad-meta', texte: t('sc_c_reste', { r: nombre(Math.max(0, e.totalTickets - e.checkedInTickets)) }) }))] : null);
    }
    const r = donnees.recentScans.filter(x => memeSoiree(x.event_id, x.event_name)).sort((a, b) => String(b.checked_in_at).localeCompare(String(a.checked_in_at)));
    const n15 = r.filter(x => Date.now() - new Date(x.checked_in_at).getTime() <= QUART_HEURE).length;
    rythme.hidden = !e;
    remplir(rythme, el('span', { class: 'ad-sc-pouls' + (n15 ? ' ad-sc-pouls--actif' : ''), 'aria-hidden': 'true' }),
      el('span', { texte: n15 === 0 ? t('sc_rythme_0') : n15 === 1 ? t('sc_rythme_1') : t('sc_rythme', { n: nombre(n15) }) }));
    remplir(recents, ...(r.length ? r.slice(0, 10).map((x, i) => el('li', { class: i === 0 ? 'ad-sc-recent--dernier' : null },
      el('span', { class: 'ad-sc-qui' }, el('span', { class: 'ad-sc-init', 'data-sc-init': true, 'aria-hidden': 'true', texte: initiales(x.holder_name || x.ticket_code) }),
        el('span', { class: 'ad-sc-qui-n' }, el('span', { texte: x.holder_name || x.ticket_code }), x.holder_name ? el('span', { class: 'ad-meta', texte: x.ticket_code }) : null)),
      el('span', { class: 'ad-meta ad-sc-h', texte: heure(x.checked_in_at) }))) : [el('li', { class: 'ad-meta', texte: t('sc_aucun_recent') })]));
    filtrer();
  }
  function filtrer() {
    const q = cherche.value.trim().toLowerCase();
    const l = donnees.attendees.filter(a => memeSoiree(a.eventId, a.eventName) && (!q || [a.holderName, a.holderEmail, a.ticketCode].some(v => String(v || '').toLowerCase().includes(q))));
    remplir(acheteurs, ...(l.length ? l.slice(0, 200).map(a => el('li', {},
      el('span', {}, el('span', { texte: a.holderName || a.holderEmail || '—' }), el('span', { class: 'ad-meta', texte: [a.holderEmail, a.ticketCode].filter(Boolean).join(' · ') })),
      el('span', { class: 'ad-statut ad-statut--' + (a.source === 'eventbrite' ? 'brouillon' : a.checkedIn ? 'publie' : 'archive'), texte: a.source === 'eventbrite' ? t('sc_eventbrite') : a.checkedIn ? t('sc_entre') : t('sc_pas_entre') }))) : [el('li', { class: 'ad-meta', texte: t('sc_aucun') })]));
  }

  async function charger(silencieux) {
    try { donnees = await fonction('admin-events'); } catch (e) { if (!silencieux) signaler(e, () => charger(false)); return; }
    const e = soiree();
    choisi = e ? e.id : donnees.events.length === 1 ? donnees.events[0].id : null;
    dessiner();
  }

  function reponseRefus(e) {
    const c = e.corps || {};
    if (c.status === 'already_checked_in') return montrer('attention', t('sc_deja'), [c.ticket?.checked_in_at ? t('sc_deja_le', { d: heure(c.ticket.checked_in_at) }) : null, ...billet(c.ticket)]);
    if (c.status === 'wrong_event') return montrer('erreur', t('sc_mauvais'), [t('sc_mauvais_d', { e: c.ticket?.event_name || '' }), ...billet(c.ticket)]);
    if (c.status === 'not_found') return montrer('erreur', t('sc_introuvable'), [t('sc_introuvable_d')]);
    return montrer('erreur', t('sc_invalide', { s: c.status || e.statut }), billet(c.ticket));
  }

  function pret() {
    const v = extraireCode(code.value);
    code.value = v;
    if (!choisi) { montrer('erreur', t('sc_err_soiree')); choix.focus(); return null; }
    if (!v) { montrer('erreur', t('sc_err_code')); code.focus(); return null; }
    return v;
  }

  async function entrer() {
    const v = pret(); if (!v || enCours) return;
    enCours = true; btEntrer.disabled = true;
    try {
      const d = await fonction('check-in-ticket', { methode: 'POST', corps: { ticket: v, eventId: choisi, eventName: soiree()?.name || '' } });
      montrer('ok', t('sc_ok'), billet(d.ticket)); son(true);
      const e = soiree(); if (e) e.checkedInTickets += 1;
      code.value = '';
      dessiner(); charger(true);
    } catch (e) {
      if (e.statut === 404 || e.statut === 409) { reponseRefus(e); son(false); } else signaler(e, entrer);
    } finally { enCours = false; btEntrer.disabled = false; if (!camera) code.focus(); }
  }

  async function verifier() {
    const v = pret(); if (!v) return;
    try {
      const d = await fonction('validate-ticket', { query: `?ticket=${encodeURIComponent(v)}&eventId=${encodeURIComponent(choisi)}&eventName=${encodeURIComponent(soiree()?.name || '')}` });
      if (d.status === 'already_checked_in') return reponseRefus({ corps: d });
      if (d.valid) return montrer('info', t('sc_valide'), billet(d.ticket));
      return reponseRefus({ corps: d });
    } catch (e) { if (e.statut === 404 || e.statut === 409) reponseRefus(e); else signaler(e, verifier); }
  }

  btCamera.addEventListener('click', async () => {
    if (camera) { await arreterCamera(); viseur.hidden = zoneCamera.hidden = true; btCamera.textContent = t('sc_camera'); btCamera.setAttribute('aria-pressed', 'false'); return; }
    if (!choisi) { montrer('erreur', t('sc_err_soiree')); choix.focus(); return; }
    viseur.hidden = zoneCamera.hidden = false; btCamera.textContent = t('sc_camera_stop'); btCamera.setAttribute('aria-pressed', 'true');
    try {
      const Html5Qrcode = await chargerBibliotheque();
      camera = new Html5Qrcode('sc-camera');
      const cam = camera;
      await cam.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 }, lu => {
        const v = extraireCode(lu), maintenant = Date.now();
        if (enCours || (v === dernier.code && maintenant - dernier.a < MEME_CODE_MS)) return;
        dernier = { code: v, a: maintenant };
        code.value = v; entrer();
      }, () => {});
      if (!actif()) { try { await cam.stop(); } catch { /* déjà arrêtée */ } }
    } catch {
      camera = null; viseur.hidden = zoneCamera.hidden = true; btCamera.textContent = t('sc_camera'); btCamera.setAttribute('aria-pressed', 'false');
      montrer('erreur', t('sc_camera_err'));
    }
  });

  choix.addEventListener('change', () => { choisi = choix.value || null; try { sessionStorage.setItem(CLE, choisi || ''); } catch { /* rien */ } resultat.hidden = true; dessiner(); });
  cherche.addEventListener('input', filtrer);
  const btEntrer = el('button', { type: 'submit', class: 'ad-bt ad-bt--principal', 'data-sc-entrer': true, texte: t('sc_entrer') });
  const form = el('form', { class: 'ad-sc-form', novalidate: true },
    el('div', { class: 'ad-champ' }, el('label', { for: 'sc-code', texte: t('sc_code') }), code, el('p', { class: 'ad-aide', id: 'sc-code-aide', texte: t('sc_code_aide') })),
    el('div', { class: 'ad-actions' }, btEntrer, el('button', { type: 'button', class: 'ad-bt', 'data-sc-verifier': true, texte: t('sc_verifier'), onclick: verifier })));
  form.addEventListener('submit', ev => { ev.preventDefault(); entrer(); });

  await charger(false);
  if (!actif()) return;
  main.removeAttribute('aria-busy');
  remplir(main, 
    el('h1', { texte: t('sc_titre') }), el('p', { class: 'ad-sous', texte: t('sc_intro') }),
    el('div', { class: 'ad-sc' },
      el('section', { class: 'ad-carte ad-sc-poste' },
        el('div', { class: 'ad-champ' }, el('label', { for: 'sc-soiree', texte: t('sc_soiree') }), choix),
        donnees.events.length ? null : el('p', { class: 'ad-meta', texte: t('sc_aucune_soiree') }),
        compteur, rythme,
        btCamera, viseur, resultat, form),
      el('div', { class: 'ad-sc-listes' },
        el('section', { class: 'ad-section' }, el('h2', { texte: t('sc_recents') }), el('div', { class: 'ad-cadre' }, recents)),
        el('section', { class: 'ad-section' }, el('h2', { texte: t('sc_participants') }),
          el('div', { class: 'ad-champ' }, el('label', { for: 'sc-cherche', texte: t('sc_cherche') }), cherche), el('div', { class: 'ad-cadre' }, acheteurs)))));
  dessiner();
  if (codeInitial && choisi) verifier();
  minuteur = setInterval(() => { if (document.visibilityState === 'visible' && !enCours) charger(true); }, 30000);
}
