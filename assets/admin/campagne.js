// Ventes › Clients › Inscrits › Écrire : l'annonce se compose à gauche, le vrai e-mail se voit à droite (dessous au téléphone).
// Un essai de CETTE version est obligatoire avant l'envoi, autant de fois que voulu ; un mot changé redemande un essai. Fonction admin-campagne.
import { t, etendre, langue } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { champEssai } from './essai.js';
import { ouvrirPanneau } from './ventes-panneau.js';
import { nombre, rang } from './ventes-pieces.js';
import { bouton, dateHeure } from './listes-pieces.js';
import { vueMail } from './vue-mail.js';
import { blocCouleurs, blocOrdre, blocPhoto, blocPhotosBas, blocProgrammer, blocSoirees, couleursDe } from './campagne-blocs.js';

etendre({
  ca_titre: ['Écrire aux inscrits', 'Write to sign-ups'], ca_sous: ['Votre annonce part avec les couleurs, la photo et les prix de la page.', 'Your announcement goes out with the page’s colors, photo and prices.'],
  ca_modele: ['Type d’annonce', 'Kind of announcement'], ca_m_ouverture: ['Les ventes ouvrent', 'On sale now'], ca_m_release: ['Nouvelle release', 'New release'], ca_m_derniere: ['Dernière chance', 'Last call'], ca_m_voyage: ['Group trip', 'Group trip'], ca_m_libre: ['Message libre', 'Free message'],
  ca_page: ['Page annoncée', 'Page to announce'], ca_sans_page: ['Aucune page', 'No page'], ca_ferme: ['{n} (pas en vente)', '{n} (not on sale)'],
  ca_couleurs: ['Couleurs', 'Colors'], ca_auto: ['Selon la page', 'Follow the page'], ca_photo: ['Photo du haut', 'Top photo'], ca_photo_n: ['Photo {n}', 'Photo {n}'],
  ca_textes: ['Textes de l’e-mail (en anglais, comme le site)', 'Email texts (in English, like the site)'], ca_sujet: ['Sujet', 'Subject'], ca_etiquette: ['Pastille au-dessus du titre', 'Tag above the heading'], ca_t_titre: ['Titre', 'Heading'], ca_intro: ['Message', 'Message'],
  ca_mots: ['{name} : le prénom. {city} : le nom de la page. {dates} : ses dates. **texte** : en gras.', '{name}: first name. {city}: page name. {dates}: its dates. **text**: bold.'],
  ca_bouton: ['Bouton', 'Button'], ca_lien: ['Lien du bouton', 'Button link'], ca_lien_aide: ['Vide : la page annoncée. Sinon /page ou https://', 'Empty: the announced page. Otherwise /page or https://'],
  ca_prix: ['Montrer les prix en cours', 'Show current prices'], ca_soirees: ['Montrer les soirées de la page', 'Show the page’s parties'],
  ca_apercu: ['L’e-mail reçu', 'The email they get'], ca_a: ['À qui', 'Who gets it'], ca_liste: ['Liste', 'List'], ca_toutes: ['Tous les inscrits', 'All sign-ups'],
  ca_pas: ['Seulement ceux qui n’ont rien acheté', 'Only those who bought nothing'], ca_recents: ['Sauter ceux contactés ces 7 derniers jours', 'Skip those contacted in the last 7 days'],
  ca_compte: ['{n} personnes le recevront.', '{n} people will get it.'], ca_compte1: ['1 personne le recevra.', '1 person will get it.'], ca_compte0: ['Personne à qui écrire avec ces choix.', 'Nobody to write to with these choices.'], ca_ecartes: ['Laissés de côté : {l}.', 'Left out: {l}.'],
  ca_x_desinscrits: ['désinscrits ({n})', 'unsubscribed ({n})'], ca_x_deja: ['l’ont déjà reçu ({n})', 'already got it ({n})'], ca_x_acheteurs: ['ont déjà acheté ({n})', 'already bought ({n})'], ca_x_recents: ['contactés cette semaine ({n})', 'contacted this week ({n})'],
  ca_essai: ['L’essai, puis l’envoi', 'Test, then send'], ca_essai_non: ['Envoyez-vous d’abord un essai de cette version. Autant de fois que vous voulez.', 'Send yourself a test of this version first. As many times as you like.'], ca_essai_oui: ['Essai de cette version envoyé le {d}. Vous pouvez envoyer.', 'Test of this version sent {d}. You can send.'],
  ca_envoyer: ['Envoyer à {n} personnes', 'Send to {n} people'], ca_envoyer1: ['Envoyer à 1 personne', 'Send to 1 person'], ca_envoyer0: ['Envoyer', 'Send'], ca_conf: ['Envoyer « {s} » à {n} personnes ? Un e-mail parti ne se rattrape pas.', 'Send “{s}” to {n} people? A sent email can’t be taken back.'],
  ca_cours: ['Envoi en cours : {n} partis, {r} restants. Gardez cette page ouverte.', 'Sending: {n} sent, {r} left. Keep this page open.'], ca_fini: ['E-mails envoyés : {n}.', 'Emails sent: {n}.'], ca_refuses: ['Adresses refusées : {n}.', 'Addresses refused: {n}.'],
  ca_arret: ['Envoi arrêté après {n} e-mails. Touchez Envoyer pour reprendre : personne ne le recevra deux fois.', 'Sending stopped after {n} emails. Tap Send to resume: nobody gets it twice.'],
  ca_histo: ['Annonces envoyées', 'Sent announcements'], ca_histo_l: ['{l}, {n} e-mails', '{l}, {n} emails'],
  ca_pret: ['Envoi impossible pour l’instant : la clé UNSUBSCRIBE_SECRET manque dans Netlify (lien de désinscription obligatoire).', 'Can’t send yet: the UNSUBSCRIBE_SECRET key is missing in Netlify (unsubscribe link required).'],
  ca_e_texte_manquant: ['Il faut un sujet, un titre et un message.', 'A subject, a heading and a message are needed.'], ca_e_mot_inconnu: ['{mot} n’est pas un mot connu. Retirez-le ou corrigez-le.', '{mot} isn’t a known word. Remove or fix it.'], ca_e_mot_sans_page: ['{mot} a besoin d’une page : choisissez-en une ou retirez ce mot.', '{mot} needs a page: pick one or remove the word.'],
  ca_e_lien: ['Le lien commence par / ou https://', 'The link starts with / or https://'], ca_e_page_absente: ['Cette page n’est plus publiée ou elle est passée.', 'This page is no longer published, or it is over.'], ca_e_essai_requis: ['Le texte a changé : renvoyez-vous un essai.', 'The text changed: send yourself a test again.'],
  ca_e_achats_illisibles: ['Achats illisibles pour l’instant : rien n’est parti. Réessayez.', 'Purchases can’t be read right now: nothing was sent. Try again.'], ca_e_liste: ['Cette liste n’existe plus. Choisissez-en une autre.', 'This list no longer exists. Pick another one.'],  ca_e_photo: ['Cette photo ne va pas dans un e-mail. Prenez-la dans Médias.', 'This photo can’t go in an email. Pick one from Media.'], ca_e_couleurs: ['Une de vos couleurs est illisible. Choisissez-la à nouveau.', 'One of your colors can’t be read. Pick it again.'], ca_e_lien2_manquant: ['Le second bouton a besoin d’un lien.', 'The second button needs a link.'],
  ca_e_date: ['Choisissez une date et une heure.', 'Pick a date and a time.'], ca_e_date_passee: ['Choisissez une heure dans plus de 5 minutes.', 'Pick a time more than 5 minutes away.'], ca_e_date_loin: ['Quatre mois à l’avance au plus.', 'Four months ahead at most.'], ca_e_trop_prevues: ['Trop d’annonces programmées. Annulez-en une.', 'Too many scheduled announcements. Cancel one.'],
 ca_e_autre: ['Lecture impossible. Réessayez dans un instant.', 'Could not load. Try again in a moment.'],
});

const TEXTES = ['etiquette', 'sujet', 'titre', 'intro', 'bouton'], MAX = { etiquette: 40, sujet: 200, titre: 160, intro: 1500, bouton: 60, lien: 300, bouton2: 60, lien2: 300 };
const ATTENTE_MS = 500, HISTO = 5;
/* gardé tant que l'Admin reste ouvert : fermer le panneau ne perd pas le texte */
const memoire = { textes: {}, choix: null, ouverts: new Set() };
const codeErreur = e => { const c = e?.corps?.code, k = 'ca_e_' + c, s = t(k, { mot: e?.corps?.mot || '' }); return c && s !== k ? s : t('ca_e_autre'); };

function modeleDepart(pages, liste) {
  const page = pages.find(p => 'notif:' + p.slug === liste) || pages.find(p => p.vend) || pages[0];
  return { modele: page?.genre === 'voyage' ? 'voyage' : page ? 'ouverture' : 'libre', page: page?.slug || '', theme: 'auto', couleurs: null, photo: '', photos: [], lien: '', bouton2: '', lien2: '', prix: true, soirees: true, seulement: null, ordre: null };
}

/** listes : [{ cle, nom }] ; depart : { liste, pas } ; surEnvoi() après un envoi. */
export async function ouvrirCampagne({ listes, depart, achatsLus }, { fonction, annoncer, signaler, surEnvoi }) {
  const zone = el('div', { class: 'an', 'aria-busy': 'true' }, squelette(t('chargement'), 'court'));
  ouvrirPanneau({ titre: t('ca_titre'), sous: t('ca_sous'), cle: 'campagne' }, zone);
  const appeler = corps => fonction('admin-campagne', { methode: 'POST', corps });
  let a;
  try { a = await fonction('admin-campagne', { frais: true }); } catch (e) { zone.removeAttribute('aria-busy'); remplir(zone, el('p', { class: 'mka-err', role: 'alert', texte: t('ca_e_autre') })); return signaler(e); }
  zone.removeAttribute('aria-busy');

  const c = memoire.choix ||= modeleDepart(a.pages, depart.liste), cible = { liste: depart.liste, pas: !!(depart.pas && achatsLus), recents: true };
  if (c.page && !a.pages.some(p => p.slug === c.page)) Object.assign(c, { page: '', photo: '', seulement: null });
  const textes = () => (memoire.textes[c.modele] ||= Object.fromEntries(TEXTES.map(k => [k, a.modeles.find(m => m.cle === c.modele)?.[k] || ''])));
  const contenu = () => ({ ...c, ...textes() });
  let compte = null, essaye = null, valide = false, envoi = crypto.randomUUID(), occupe = false, numero = 0, minuterie, programme;

  const cadre = el('iframe', { class: 'an-cadre', sandbox: '', title: t('ca_apercu'), 'data-ca-apercu': true }), sujet = el('p', { class: 'an-sujet', 'data-ca-sujet': true });
  const vue = vueMail(cadre);
  const err = el('p', { class: 'mka-err', id: 'ca-err', role: 'alert', 'data-ca-err': true }), dit = el('div', { 'aria-live': 'polite' }), etatEssai = el('p', { class: 'an-etat', 'data-ca-essaye': true }), nb = el('p', { class: 'an-nb', 'data-ca-compte': true, 'aria-live': 'polite' });
  const btEnvoi = bouton(t('ca_envoyer0'), envoyer, { 'data-ca-envoyer': true }); btEnvoi.classList.add('vz-bt--mal');

  function peindre() {
    const n = compte?.envoyer;
    etatEssai.textContent = essaye ? t('ca_essai_oui', { d: dateHeure(essaye) }) : t('ca_essai_non'); etatEssai.dataset.caEssaye = essaye ? 'oui' : 'non';
    btEnvoi.textContent = n > 1 ? t('ca_envoyer', { n: nombre(n) }) : t(n === 1 ? 'ca_envoyer1' : 'ca_envoyer0');
    btEnvoi.disabled = occupe || !a.pret || !valide || !essaye || !n; programme?.peindre();
    const exclus = compte ? ['desinscrits', 'deja', 'acheteurs', 'recents'].filter(k => compte[k]).map(k => t('ca_x_' + k, { n: nombre(compte[k]) })) : [];
    nb.textContent = compte ? [n > 1 ? t('ca_compte', { n: nombre(n) }) : t(n ? 'ca_compte1' : 'ca_compte0'), exclus.length ? t('ca_ecartes', { l: exclus.join(', ') }) : ''].filter(Boolean).join(' ') : '';
  }
  /* aperçu et compte relus après une courte pause ; une réponse en retard est ignorée */
  async function relire() {
    const moi = ++numero;
    const [v, q] = await Promise.allSettled([appeler({ action: 'apercu', contenu: contenu() }), appeler({ action: 'compte', contenu: contenu(), cible })]);
    if (moi !== numero) return;
    valide = v.status === 'fulfilled'; essaye = valide ? v.value.essaye : null; compte = q.status === 'fulfilled' ? q.value : null;
    if (valide) { vue.montrer(v.value.html); sujet.textContent = v.value.sujet; }
    err.textContent = valide ? (compte ? '' : codeErreur(q.reason)) : codeErreur(v.reason);
    cadre.classList.remove('an-vieux'); peindre();
  }
  function change() {
    essaye = null; valide = false; numero++; envoi = crypto.randomUUID(); dit.replaceChildren(); cadre.classList.add('an-vieux'); peindre();
    clearTimeout(minuterie); minuterie = setTimeout(relire, ATTENTE_MS);
  }

  async function envoyer() {
    if (!window.confirm(t('ca_conf', { s: sujet.textContent, n: nombre(compte.envoyer) }))) return;
    occupe = true; btEnvoi.setAttribute('aria-busy', 'true'); peindre();
    let envoyes = 0, refuses = 0, faute = null;
    try {
      for (;;) {
        const r = await appeler({ action: 'envoi', contenu: contenu(), cible, envoi });
        envoyes += r.envoyes; refuses += r.refuses;
        if (!r.reste || !(r.envoyes + r.refuses)) break;
        dit.replaceChildren(el('p', { class: 'mka-note', texte: t('ca_cours', { n: nombre(envoyes), r: nombre(r.reste) }) }));
      }
    } catch (e) { faute = e; envoyes += e?.corps?.envoyes || 0; }
    occupe = false; btEnvoi.removeAttribute('aria-busy');
    const texte = faute ? (faute.corps?.code && !['panne', 'suivi'].includes(faute.corps.code) ? codeErreur(faute) : t('ca_arret', { n: nombre(envoyes) })) : [t('ca_fini', { n: nombre(envoyes) }), refuses ? t('ca_refuses', { n: nombre(refuses) }) : ''].filter(Boolean).join(' ');
    dit.replaceChildren(el('p', { class: faute ? 'mka-err' : 'mka-note', 'data-ca-fini': faute ? 'non' : 'oui', texte })); annoncer?.(texte, { ton: faute ? 'erreur' : 'ok' });
    if (envoyes) surEnvoi?.();
    await relire();
  }

  const essai = champEssai({ prefixe: 'ca', erreur: err, resultat: dit, annoncer: annoncer || (() => {}), avant: () => valide && a.pret && !occupe,
    envoyer: async adresse => {
      const fige = numero, r = await appeler({ action: 'essai', contenu: contenu(), test: adresse }).catch(e => { throw e.corps?.code === 'adresse' ? e : Object.assign(new Error('essai'), { corps: { error: codeErreur(e) } }); });
      if (r.sent === 1 && fige === numero) { essaye = new Date().toISOString(); peindre(); }
      return r;
    } });
  essai.bouton.classList.add('vz-bt', 'vz-bt--plein'); essai.bouton.classList.remove('mka-bt'); essai.bouton.disabled = !a.pret;

  const champ = (k, noeud, aide) => el('div', { class: 'mka-champ' }, el('label', { for: 'ca-' + k, texte: t(k === 'titre' ? 'ca_t_titre' : /2$/.test(k) ? 'cb_' + k : 'ca_' + k) }), noeud, aide ? el('p', { class: 'mka-aide', id: `ca-${k}-aide`, texte: aide }) : null);
  const saisie = (k, cibleObjet, aide) => { const n = el(k === 'intro' ? 'textarea' : 'input', { id: 'ca-' + k, maxlength: MAX[k], ...(k === 'intro' ? { rows: 5 } : { type: 'text', autocomplete: 'off' }), ...(/^lien/.test(k) ? { inputmode: 'url', autocapitalize: 'none', spellcheck: 'false' } : {}), ...(aide ? { 'aria-describedby': `ca-${k}-aide` } : {}), oninput: e => { cibleObjet()[k] = e.currentTarget.value; change(); } }); n.value = cibleObjet()[k] || ''; return champ(k, n, aide); };
  const choix = (id, options, valeur, faire) => { const s = el('select', { id: 'ca-' + id, onchange: e => faire(e.currentTarget.value) }, ...options.map(([v, nom]) => el('option', { value: v, texte: nom }))); s.value = valeur; return champ(id, s); };
  const coche = (id, objet, k, faire) => { const i = el('input', { type: 'checkbox', id: 'ca-' + id, onchange: e => { objet[k] = e.currentTarget.checked; faire(); } }); i.checked = objet[k]; return el('label', { class: 'an-coche', for: 'ca-' + id }, i, el('span', { texte: t('ca_' + id) })); };

  const reglages = el('div', { class: 'an-champs' });
  function dessiner() {
    const redessiner = cible => { dessiner(); reglages.querySelector(cible)?.focus({ preventScroll: true }); }, outils = { c, change, redessiner };
    const pli = (cle, ...x) => { const d = el('details', { class: 'vz-pli', 'data-ca-pli': cle }, el('summary', { texte: t('cb_' + cle) }), el('div', { class: 'vz-pli-corps' }, ...x)); d.open = memoire.ouverts.has(cle); d.addEventListener('toggle', () => memoire.ouverts[d.open ? 'add' : 'delete'](cle)); return d; };
    const page = a.pages.find(p => p.slug === c.page), photos = page?.photos || [], fr = langue === 'en' ? 1 : 0;
    const pastille = (cle, nom, th) => el('button', { type: 'button', class: 'an-theme', 'data-ca-theme': cle, 'aria-pressed': String(c.theme === cle), onclick: () => { if (cle === 'perso') c.couleurs ||= couleursDe(a.themes.find(x => x.cle === c.theme) || a.themes[0]); c.theme = cle; redessiner(`[data-ca-theme="${cle}"]`); change(); } },
      el('i', { 'aria-hidden': 'true', style: th ? `background:linear-gradient(120deg,${th.bande[0]},${th.bande[1]} 58%,${th.papier} 58%);--a:${th.accent}` : null }), el('span', { texte: nom }));
    remplir(reglages,
      choix('modele', a.modeles.map(m => [m.cle, t('ca_m_' + m.cle)]), c.modele, v => { c.modele = v; dessiner(); reglages.querySelector('#ca-modele').focus({ preventScroll: true }); change(); }),
      choix('page', [['', t('ca_sans_page')], ...a.pages.map(p => [p.slug, `${p.vend ? p.nom : t('ca_ferme', { n: p.nom })}, ${p.dates}`])], c.page, v => { Object.assign(c, { page: v, photo: '', seulement: null }); dessiner(); reglages.querySelector('#ca-page').focus({ preventScroll: true }); change(); }),
      el('div', { class: 'mka-champ' }, el('p', { class: 'an-nom', id: 'ca-coul', texte: t('ca_couleurs') }), el('div', { class: 'an-themes', role: 'group', 'aria-labelledby': 'ca-coul' }, pastille('auto', t('ca_auto'), null), ...a.themes.map(x => pastille(x.cle, x.nom[fr], x)), pastille('perso', t('cb_perso'), c.couleurs ? { ...c.couleurs, bande: [c.couleurs.bande, c.couleurs.bande] } : null)),
        c.theme === 'perso' ? blocCouleurs(outils) : null),
      blocPhoto({ ...outils, photos }),
      el('h3', { texte: t('ca_textes') }), saisie('sujet', textes), saisie('etiquette', textes), saisie('titre', textes), saisie('intro', textes, t('ca_mots')), saisie('bouton', textes), saisie('lien', () => c, t('ca_lien_aide')),
      page?.vend ? coche('prix', c, 'prix', change) : null, page?.soirees?.length ? coche('soirees', c, 'soirees', () => { redessiner('#ca-soirees'); change(); }) : null, page?.soirees?.length && c.soirees ? blocSoirees({ ...outils, soirees: page.soirees }) : null,
      pli('second', saisie('bouton2', () => c), saisie('lien2', () => c, t('cb_lien2_aide'))), pli('bas', blocPhotosBas({ ...outils, max: a.photosMax })), pli('ordre', blocOrdre({ ...outils, blocs: a.blocs })));
  }
  dessiner();
  const nomListe = l => (l === 'toutes' ? t('ca_toutes') : listes.find(x => x.cle === l)?.nom || l);
  programme = blocProgrammer({ prevues: a.prevues, ici: a.ici, nomListe, codeErreur, annoncer, peut: () => a.pret && valide && !!essaye && !occupe,
    programmer: async quand => { const id = envoi, r = await appeler({ action: 'programmer', contenu: contenu(), cible, quand, envoi: id }); envoi = crypto.randomUUID(); return r.prevues.map(p => ({ ...p, neuf: p.id === id })); },
    annuler: async id => (await appeler({ action: 'annuler', id })).prevues });
  const surCible = () => { numero++; relire(); };
  remplir(zone,
    a.pret ? null : el('p', { class: 'mka-err', role: 'alert', 'data-ca-pret': 'non', texte: t('ca_pret') }),
    el('div', { class: 'an-deux' }, reglages, el('div', { class: 'an-vue' }, el('h3', { texte: t('ca_apercu') }), sujet, vue.boutons, cadre)),
    el('section', {}, el('h3', { texte: t('ca_a') }), choix('liste', [['toutes', t('ca_toutes')], ...listes.map(l => [l.cle, l.nom])], cible.liste, v => { cible.liste = v; surCible(); }),
      achatsLus ? coche('pas', cible, 'pas', surCible) : null, coche('recents', cible, 'recents', surCible), nb),
    el('section', { class: 'an-fin' }, el('h3', { texte: t('ca_essai') }), etatEssai, essai.champ, err, dit, el('div', { class: 'vz-actes' }, essai.bouton, btEnvoi)),
    programme.noeud,
    a.historique.length ? el('section', { 'data-ca-histo': true }, el('h3', { texte: t('ca_histo') }), ...a.historique.slice(0, HISTO).map(h => rang({ nom: h.sujet, valeur: dateHeure(h.t), sous: t('ca_histo_l', { l: nomListe(h.liste), n: nombre(h.envoyes) }) }))) : null);
  peindre(); await relire();
}
