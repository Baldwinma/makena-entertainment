// Ventes › Clients › Inscrits : une ligne par personne (Get notified, page Sign up, listes d'attente), rangée par jour, la plus récente en haut.
// Une liste se choisit dans la rangée de filtres ; une personne touchée s'ouvre dans le panneau. Lit admin-listes.
import { t, etendre } from './i18n.js';
import { el, remplir, telechargerCsv, squelette } from './dom.js';
import { feuille } from './mouvement.js';
import { ouvrirPanneau } from './ventes-panneau.js';
import { barre, nombre, rang, vide } from './ventes-pieces.js';
import { avecAchats, personnes, chercher, quand, nomListe, rendement } from './listes-calc.js';
import { bouton, copier, dateCourte, dateHeure, erreur, locale, puces, recherche, trio } from './listes-pieces.js';

etendre({
  ls_note: ['Tous les inscrits du site, quelle que soit la période choisie en haut.', 'Everyone who signed up on the site, whatever period is picked above.'],
  ls_accueil: ['Accueil', 'Home page'], ls_membres: ['Page Sign up', 'Sign up page'], ls_attente_de: ['Attente : {n}', 'Waitlist: {n}'],
  ls_personnes: ['personnes', 'people'], ls_semaine: ['cette semaine', 'this week'], ls_attendent: ['en liste d’attente', 'on a waitlist'],
  ls_chercher: ['Chercher un inscrit', 'Find a sign-up'], ls_chercher_ex: ['Nom, e-mail, téléphone', 'Name, email, phone'],
  ls_filtre: ['Choisir une liste', 'Pick a list'], ls_toutes: ['Tous', 'All'], ls_envies: ['Leurs envies : {l}', 'What they want: {l}'],
  ls_auj: ['Aujourd’hui', 'Today'], ls_hier: ['Hier', 'Yesterday'], ls_sem: ['Cette semaine', 'This week'], ls_inconnue: ['Date inconnue', 'Unknown date'],
  ls_plus: ['Voir la suite ({n})', 'Show more ({n})'],
  ls_copier: ['Copier les {n} e-mails', 'Copy the {n} emails'], ls_copier1: ['Copier l’e-mail', 'Copy the email'], ls_copie: ['E-mails copiés', 'Emails copied'], ls_copie1: ['E-mail copié', 'Email copied'], ls_csv: ['Exporter en CSV', 'Export CSV'],
  ls_aucun: ['Aucun inscrit pour l’instant. Les e-mails laissés sur le site apparaîtront ici.', 'No sign-ups yet. Emails left on the site will show here.'],
  ls_rien: ['Personne ne correspond.', 'Nobody matches.'], ls_effacer: ['Effacer la recherche', 'Clear search'],
  ls_email: ['E-mail', 'Email'], ls_tel: ['Téléphone', 'Phone'], ls_choix: ['Envies', 'Wants'], ls_ses: ['Ses inscriptions', 'Their sign-ups'], ls_prevenu: ['prévenu le {d}', 'alerted {d}'],
  ls_achete: ['A acheté', 'Bought'], ls_pas: ['Pas encore acheté', 'Not bought yet'], ls_achats: ['Ses achats', 'Their purchases'],
  ls_rend: ['Ce que chaque liste rapporte', 'What each list brings'], ls_rend_n: ['{a} sur {n} ont acheté', '{a} of {n} bought'], ls_rend_note: ['Achats faits après l’inscription.', 'Purchases made after signing up.'], ls_rend_plus: ['Voir toutes les listes', 'Show all lists'],
  ls_auto: ['Envois automatiques', 'Automatic emails'], ls_annonce: ['Écrire une annonce', 'Write an announcement'], ls_suivi: ['Suivi', 'Follow-up'], ls_contacte: ['Contacté le {d}', 'Contacted {d}'], ls_contacte_par: ['Contacté le {d} par {q}', 'Contacted {d} by {q}'], ls_jamais: ['Pas encore contacté', 'Not contacted yet'],
  ls_marquer: ['Marquer comme contacté', 'Mark as contacted'], ls_demarquer: ['Retirer « contacté »', 'Remove “contacted”'], ls_note_l: ['Note de l’équipe', 'Team note'], ls_noter: ['Enregistrer la note', 'Save the note'], ls_note_ok: ['Note enregistrée.', 'Note saved.'], ls_suivi_err: ['Suivi illisible pour l’instant : rouvrez cet écran.', 'Follow-up can’t be read right now: reopen this screen.'],
  ls_ecrire: ['Écrire un e-mail', 'Send an email'], ls_whatsapp: ['Ouvrir WhatsApp', 'Open WhatsApp'],
});

const PAR_PAGE = 25, REND_MAX = 5, NOTE_MAX = 500, TOUTES = 'toutes', SEMAINE = ['auj', 'hier', 'semaine'];
const COULEUR = { notif: 'var(--vz-tq)', membres: 'var(--vz-vi)', attente: 'var(--vz-or)' };
const ORDRE = ['notif', 'membres', 'attente'];
const nomDe = p => [p.prenom, p.nom].filter(Boolean).join(' ');
const initiales = p => (p.prenom || p.nom ? [p.prenom, p.nom].filter(Boolean).map(x => [...x][0]).join('') : [...p.email][0] || '?').toUpperCase();
const titreJour = c => ({ auj: t('ls_auj'), hier: t('ls_hier'), semaine: t('ls_sem'), inconnue: t('ls_inconnue') }[c] || (s => s.charAt(0).toUpperCase() + s.slice(1))(new Date(c + '-15T12:00:00').toLocaleDateString(locale(), { month: 'long', year: 'numeric' })));
const heure = s => new Date(s).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

/** Note et dernier contact d'une personne. Écrire ou WhatsApp la marque tout seul. Rend le bloc et de quoi marquer. */
function blocSuivi(p, suivi, { fonction, annoncer, signaler }) {
  if (!suivi) return { bloc: el('p', { class: 'mka-err', texte: t('ls_suivi_err') }), marquer: () => {} };
  const etat = el('p', { class: 'lg-suivi', 'data-ls-contacte': true, 'aria-live': 'polite' }), note = el('textarea', { id: 'ls-note', rows: 2, maxlength: NOTE_MAX });
  const lire = () => suivi[p.email] || { note: '', contacte: '', par: '' };
  note.value = lire().note;
  const ecrire = async (b, corps, dit) => {
    if (b) b.disabled = true;
    try { suivi[p.email] = (await fonction('admin-suivi', { methode: 'POST', corps: { email: p.email, ...corps } })).suivi; peindre(); if (dit) annoncer?.(dit, { ton: 'ok' }); } catch (e) { signaler(e); } finally { if (b) b.disabled = false; }
  };
  const btMarque = bouton('', () => ecrire(btMarque, { contacte: !lire().contacte }), { 'data-ls-marquer': true }), btNote = bouton(t('ls_noter'), () => ecrire(btNote, { note: note.value }, t('ls_note_ok')), { 'data-ls-noter': true });
  function peindre() { const s = lire(); etat.textContent = s.contacte ? t(s.par ? 'ls_contacte_par' : 'ls_contacte', { d: dateHeure(s.contacte), q: s.par }) : t('ls_jamais'); btMarque.textContent = t(s.contacte ? 'ls_demarquer' : 'ls_marquer'); }
  peindre();
  return { marquer: () => ecrire(null, { contacte: true }), bloc: el('section', { 'data-ls-suivi': true }, el('h3', { texte: t('ls_suivi') }), etat, el('div', { class: 'mka-champ' }, el('label', { for: 'ls-note', texte: t('ls_note_l') }), note), el('div', { class: 'vz-actes' }, btNote, btMarque)) };
}

/** Une barre par liste : combien ont acheté après s'être inscrits. */
function blocRendement(l, noms) {
  if (!l?.length || !l.some(x => x.acheteurs)) return null;
  const max = Math.max(...l.map(x => x.total)), un = x => rang({ nom: noms.get(x.liste), point: COULEUR[x.type], valeur: t('ls_rend_n', { a: nombre(x.acheteurs), n: nombre(x.total) }), bas: el('span', { class: 'lg-double', 'aria-hidden': 'true' }, barre(x.total, max, 'var(--vz-haut)'), barre(x.acheteurs, max, COULEUR[x.type])), attrs: { 'data-ls-rend': x.liste } });
  const suite = l.slice(REND_MAX), boite = el('div', {}, ...l.slice(0, REND_MAX).map(un));
  const bt = suite.length ? bouton(t('ls_rend_plus'), () => { boite.append(...suite.map(un)); bt.remove(); }, { 'data-ls-rend-plus': true }) : null;
  return el('section', { class: 'lg-rend', 'data-ls-rendement': true }, el('h3', { class: 'lg-jour', texte: t('ls_rend') }), boite, bt, el('p', { class: 'vz-s', texte: t('ls_rend_note') }));
}

function panneauInscrit(p, noms, suivi, outils) {
  const { annoncer } = outils, s = blocSuivi(p, suivi, outils);
  const ligne = (nom, valeur) => (valeur ? rang({ nom, valeur }) : null), nom = nomDe(p), numero = p.tel.replace(/\D/g, '');
  ouvrirPanneau({ titre: nom || p.email, sous: nom ? p.email : '', cle: 'inscrit:' + p.email },
    p.tel || p.choix.length ? el('section', {}, ligne(t('ls_tel'), p.tel), ligne(t('ls_choix'), p.choix.join(', '))) : null,
    el('section', { 'data-ls-ses': true }, el('h3', { texte: t('ls_ses') }), ...p.listes.map(l => rang({ nom: noms.get(l.liste), valeur: dateHeure(l.t), point: COULEUR[l.type], sous: l.alerte ? t('ls_prevenu', { d: dateCourte(l.alerte) }) : '' }))),
    p.achats?.length ? el('section', { 'data-ls-achats': true }, el('h3', { texte: t('ls_achats') }), ...p.achats.map(a => rang({ nom: a.nom, valeur: dateCourte(a.t) }))) : null,
    s.bloc,
    el('div', { class: 'vz-actes' },
      el('a', { class: 'vz-bt vz-bt--plein', onclick: s.marquer, href: 'mailto:' + encodeURIComponent(p.email).replace('%40', '@'), texte: t('ls_ecrire') }),
      p.tel.startsWith('+') && numero.length > 6 ? el('a', { class: 'vz-bt', onclick: s.marquer, href: 'https://wa.me/' + numero, target: '_blank', rel: 'noopener noreferrer', 'data-ls-whatsapp': true, texte: t('ls_whatsapp') }) : null,
      bouton(t('ls_copier1'), () => copier(p.email, t('ls_copie1'), annoncer))));
}

function ligneInscrit(p, noms, tranche, ouvrir, contacte) {
  const nom = nomDe(p);
  return el('button', { type: 'button', class: `lg-ligne${nom ? '' : ' lg-ligne--seul'}`, 'data-ls-inscrit': p.email, onclick: ouvrir },
    el('span', { class: 'lg-ini', style: `--c:${COULEUR[p.listes[0].type] || 'var(--mut)'}`, 'aria-hidden': 'true', texte: initiales(p) }),
    el('b', { class: 'lg-nom', texte: nom || p.email }), nom ? el('span', { class: 'lg-mail', texte: p.email }) : null, el('span', { class: 'lg-tel', texte: p.tel }),
    el('small', { class: 'lg-ou' }, p.listes.map(l => noms.get(l.liste)).join(', '), p.achats?.length ? el('b', { class: 'lg-achete', 'data-ls-achete': true, texte: t('ls_achete') }) : null, contacte ? el('span', { class: 'lg-contacte', 'data-ls-vu': true, texte: t('ls_contacte', { d: dateCourte(contacte) }) }) : null),
    el('small', { class: 'lg-quand', texte: tranche === 'auj' || tranche === 'hier' ? heure(p.t) : dateCourte(p.t) }));
}

/* une liste seule garde ses colonnes d'avant ; « Tous » réunit tout, une personne par ligne */
function lignesCsv(liste, vus, noms) {
  if (!liste) return [['email', 'first_name', 'last_name', 'phone', 'choices', 'lists', 'date', 'purchases'], ...vus.map(p => [p.email, p.prenom, p.nom, p.tel, p.choix.join(', '), p.listes.map(l => noms.get(l.liste)).join(' / '), p.t, (p.achats || []).map(a => a.nom).join(' / ')])];
  if (liste.type === 'membres') return [['first_name', 'last_name', 'email', 'phone', 'date'], ...vus.map(p => [p.prenom, p.nom, p.email, p.tel, p.t])];
  const alerte = p => p.listes[0].alerte;
  if (liste.type === 'notif') return [['email', 'first_name', 'phone', 'choices', 'date', 'alerted'], ...vus.map(p => [p.email, p.prenom, p.tel, p.choix.join(', '), p.t, alerte(p)])];
  return [['email', 'date', 'alerted'], ...vus.map(p => [p.email, p.t, alerte(p)])];
}

function envies(l) {
  const n = new Map();
  for (const p of l) for (const c of p.choix) n.set(c, (n.get(c) || 0) + 1);
  return n.size ? t('ls_envies', { l: [...n].sort((a, b) => b[1] - a[1]).map(([c, x]) => `${c} (${nombre(x)})`).join(', ') }) : '';
}

function ecran(listes, achats, suivi, outils) {
  const { annoncer, destinations = [] } = outils;
  const noms = new Map(listes.map(l => [l.liste, l.type === 'membres' ? t('ls_membres') : l.type === 'attente' ? t('ls_attente_de', { n: l.nom }) : l.id === 'site' ? t('ls_accueil') : nomListe(l, destinations)]));
  const tous = avecAchats(personnes(listes), achats), e = { liste: TOUTES, q: '', max: PAR_PAGE, pas: false };
  const parListe = new Map([[TOUTES, tous], ...listes.map(l => [l.liste, avecAchats(personnes([l]), achats)])]);
  const complet = new Map(tous.map(p => [p.email, p]));
  const triees = [...listes].sort((a, b) => ORDRE.indexOf(a.type) - ORDRE.indexOf(b.type) || b.inscrits.length - a.inscrits.length);
  const gouts = el('p', { class: 'vz-s', 'data-ls-gouts': true }), corps = el('div', { class: 'lg-corps', 'data-ls-corps-liste': true });
  const btCopier = bouton('', null, { 'data-ls-copier': true }), btCsv = bouton(t('ls_csv'), null, { 'data-ls-csv': true });
  const btAnnonce = bouton(t('ls_annonce'), async () => {
    btAnnonce.disabled = true;
    try { (await import('./campagne.js')).ouvrirCampagne({ listes: triees.map(l => ({ cle: l.liste, nom: noms.get(l.liste) })), depart: { liste: e.liste, pas: e.pas }, achatsLus: !!achats }, { ...outils, surEnvoi: outils.recharger }); }
    catch (x) { outils.signaler(x); } finally { btAnnonce.disabled = false; }
  }, { 'data-ls-annonce': true });
  btAnnonce.classList.add('vz-bt--plein');
  const btAuto = bouton(t('ls_auto'), async () => {
    btAuto.disabled = true;
    try { (await import('./envois-auto.js')).ouvrirEnvoisAuto(outils); } catch (x) { outils.signaler(x); } finally { btAuto.disabled = false; }
  }, { 'data-ls-auto': true });
  let vus = [];
  btCopier.addEventListener('click', () => copier(vus.map(p => p.email).join(', '), t('ls_copie'), annoncer));
  btCsv.addEventListener('click', () => telechargerCsv(`liste-${e.liste.replace(/[^a-z0-9_-]+/gi, '-')}.csv`, lignesCsv(listes.find(l => l.liste === e.liste), vus, noms)));
  const champ = recherche({ id: 'ls-q', libelle: t('ls_chercher'), exemple: t('ls_chercher_ex'), surSaisie: v => { e.q = v; e.max = PAR_PAGE; dessiner(); } });

  /* ceux qui restent à convaincre : la copie des e-mails et le CSV suivent ce filtre */
  const sans = l => l.filter(p => !p.achats.length), btPas = el('button', { type: 'button', 'data-ls-pas': true, onclick: () => { e.pas = !e.pas; e.max = PAR_PAGE; dessiner(); } });
  btPas.hidden = !tous.some(p => p.achats?.length);

  function dessiner() {
    vus = chercher(parListe.get(e.liste), e.q);
    if (!btPas.hidden) { btPas.replaceChildren(t('ls_pas') + ' ', el('b', { texte: nombre(sans(vus).length) })); btPas.setAttribute('aria-pressed', String(e.pas)); if (e.pas) vus = sans(vus); }
    const m = new Date(), blocs = [];
    for (const p of vus.slice(0, e.max)) {
      const c = quand(p.t, m);
      if (blocs.at(-1)?.c !== c) blocs.push({ c, l: [] });
      blocs.at(-1).l.push(el('li', {}, ligneInscrit(p, noms, c, () => panneauInscrit(complet.get(p.email), noms, suivi, outils), suivi?.[p.email]?.contacte)));
    }
    gouts.textContent = envies(vus); gouts.hidden = !gouts.textContent;
    const reste = vus.length - e.max;
    remplir(corps, ...blocs.map(b => el('section', { 'data-ls-jour': b.c }, el('h3', { class: 'lg-jour', texte: titreJour(b.c) }), el('ul', { class: 'lg-liste', role: 'list' }, ...b.l))),
      reste > 0 ? bouton(t('ls_plus', { n: nombre(reste) }), () => { const i = e.max; e.max += PAR_PAGE; dessiner(); corps.querySelectorAll('[data-ls-inscrit]')[i]?.focus({ preventScroll: true }); }, { 'data-ls-plus': true }) : null,
      vus.length ? null : vide(t('ls_rien')), !vus.length && e.q ? bouton(t('ls_effacer'), () => { champ.value = e.q = ''; dessiner(); champ.focus(); }, { 'data-ls-effacer': true }) : null);
    btCopier.textContent = vus.length === 1 ? t('ls_copier1') : t('ls_copier', { n: nombre(vus.length) });
    btCopier.disabled = btCsv.disabled = !vus.length;
  }
  dessiner();
  const m = new Date();
  return [
    trio([[nombre(tous.length), t('ls_personnes')], [nombre(tous.filter(p => SEMAINE.includes(quand(p.t, m))).length), t('ls_semaine')], [nombre(tous.filter(p => p.listes.some(l => l.type === 'attente')).length), t('ls_attendent')]], { 'data-ls-compte': true }),
    el('div', { class: 'lg-ecrire' }, btAnnonce, btAuto), blocRendement(rendement(listes, achats), noms), champ,
    listes.length > 1 ? puces({ titre: t('ls_filtre'), attr: 'data-ls-liste', actif: TOUTES, surChoix: c => { e.liste = c; e.max = PAR_PAGE; dessiner(); },
      liste: [{ cle: TOUTES, nom: t('ls_toutes'), n: tous.length }, ...triees.map(l => ({ cle: l.liste, nom: noms.get(l.liste), n: parListe.get(l.liste).length, couleur: COULEUR[l.type] }))] }) : null,
    el('div', { class: 'lg-puces', hidden: btPas.hidden }, btPas), gouts, corps, el('div', { class: 'lg-actions' }, btCopier, btCsv), el('p', { class: 'vz-s', texte: t('ls_note') }),
  ];
}

export async function afficherListes(zone, outils) {
  const { fonction, signaler } = outils, recharger = () => { outils.annoncer?.(''); return afficherListes(zone, outils); };
  zone.setAttribute('aria-busy', 'true');
  remplir(zone, squelette(t('chargement'), 'court'));
  let r;
  try { [r] = await Promise.all([fonction('admin-listes'), feuille('listes')]); } catch (e) { zone.removeAttribute('aria-busy'); erreur(zone, recharger); return signaler(e, recharger); }
  zone.removeAttribute('aria-busy');
  const listes = (r.listes || []).filter(l => l.inscrits?.length);
  remplir(zone, el('div', { class: 'vz lg' }, ...(listes.length ? ecran(listes, r.achats || null, r.suivi || null, { ...outils, recharger }) : [vide(t('ls_aucun'))])));
}
