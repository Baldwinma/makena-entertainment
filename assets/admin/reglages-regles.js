// Réglages › Règles : ambassadeurs, invitations et avis écrits en phrases dont on change les mots, puis qui reçoit quoi.
import { rangerBillets } from './billets-arbre.js';
import { t, etendre, nomme } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { creerFormulaire } from './formulaire.js';
import { section } from './ventes-pieces.js';
import { ligne, bascule } from './lignes-ecran.js';
import { motNombre, motChoix, changements } from './reglages-phrase.js';
import { panneauChamps } from './reglages-panneau.js';
import { fermerPanneau } from './ventes-panneau.js';
import { sectionPush } from './push.js';

etendre({
  rr_amb: ['Ambassadeurs', 'Ambassadors'], rr_inv: ['Invitations', 'Invites'], rr_avis: ['Avis', 'Reviews'], rr_paiement: ['Fenêtre de paiement', 'Payment window'], rr_qui: ['Qui reçoit quoi', 'Who receives what'],
  rr_amb_phrase: ['Leur code enlève {pourcentage} % au client. Ils gagnent {commission_scout} % des ventes, puis {commission_elite} % à partir de {seuil_elite} billets.', 'Their code gives the customer {pourcentage}% off. They earn {commission_scout}% of sales, then {commission_elite}% from {seuil_elite} tickets.'],
  rr_pourcentage: ['Remise du code, en %', 'Code discount, in %'], rr_commission_scout: ['Commission de départ (Scout), en %', 'Starting commission (Scout), in %'],
  rr_commission_elite: ['Commission suivante (Elite), en %', 'Next commission (Elite), in %'], rr_seuil_elite: ['Billets vendus pour passer Elite', 'Tickets sold to become Elite'],
  rr_coupon: ['Remise déjà créée dans Stripe', 'Discount already created in Stripe'], rr_coupon_non: ['Aucune : la remise de la phrase sert', 'None: the discount in the sentence is used'], rr_coupon_oui: ['{c} remplace la remise de la phrase', '{c} replaces the discount in the sentence'],
  rr_actif: ['Lien d’invitation', 'Invite link'], rr_actif_s: ['Chaque acheteur reçoit le sien', 'Every buyer gets their own'],
  rr_inv_phrase: ['Quand ses amis prennent {seuil} soirées avec son lien, l’acheteur gagne {offertes} {soirees}, valable {validite_mois} mois{sans_fin}, {portee}.', 'When friends book {seuil} nights with their link, the buyer earns {offertes} {soirees}, valid for {validite_mois} months{sans_fin}, {portee}.'],
  rr_offerte_1: ['soirée offerte', 'free night'], rr_offerte_n: ['soirées offertes', 'free nights'], rr_sans_fin: [' (sans date de fin)', ' (no end date)'],
  rr_seuil: ['Soirées prises par les amis', 'Nights booked by friends'], rr_offertes: ['Soirées offertes', 'Free nights'], rr_validite_mois: ['Mois de validité du code, 0 pour toujours', 'Months the code is valid, 0 for ever'], rr_portee: ['Où le code marche', 'Where the code works'],
  rr_p_tout: ['partout', 'everywhere'], rr_p_destination_ami: ['dans la ville de l’ami', 'in the friend’s city'], rr_p_destinations: ['dans des villes choisies', 'in chosen cities'], rr_p_billets: ['pour des soirées choisies', 'for chosen nights'],
  rr_coupe: ['Coupé : personne ne voit de lien. Cette règle servira quand vous le rallumerez ; les codes déjà gagnés restent valables.', 'Off: nobody sees a link. This rule applies once you turn it on; codes already earned stay valid.'],
  rr_progres: ['E-mail à chaque ami qui réserve', 'Email each time a friend books'], rr_progres_s: ['L’acheteur voit combien il lui en manque', 'The buyer sees how many are left'],
  rr_devenir: ['Proposer de devenir ambassadeur', 'Offer to become an ambassador'], rr_devenir_s: ['Sous le lien et dans l’e-mail du code gagné', 'Under the link and in the earned-code email'],
  rr_avis_phrase: ['Un avis de {seuil_avis} étoiles ou plus se publie tout seul. En dessous, il attend votre accord.', 'A review of {seuil_avis} stars or more is published on its own. Below that, it waits for your approval.'],
  rr_seuil_avis: ['Étoiles pour publier tout seul', 'Stars to publish on its own'],
  rr_mots: ['Mots interdits', 'Banned words'], rr_mots_non: ['Aucun pour l’instant', 'None yet'],
  rr_candidature: ['Candidatures d’ambassadeurs', 'Ambassador applications'], rr_messages: ['Messages de la page Contact', 'Contact page messages'], rr_contact: ['Adresse montrée aux clients', 'Address shown to customers'],
  rr_alerte: ['Alerte en cas de panne', 'Alert when something breaks'], rr_alerte_s: ['Un e-mail si une page, un paiement ou un billet a un problème', 'An email if a page, a payment or a ticket has a problem'],
rr_n_ajout: ['Ajouter une adresse', 'Add an address'], rr_n_sous: ['Choisissez ce que cette adresse reçoit', 'Choose what this address receives'], rr_n_neuve: ['Nouvelle adresse', 'New address'], rr_n_rien: ['Ne reçoit rien', 'Receives nothing'],
  rr_n_ventes: ['ventes', 'sales'], rr_n_problemes: ['problèmes du site', 'site problems'], rr_n_messages: ['messages', 'messages'], rr_n_candidatures: ['candidatures', 'applications'],
  rr_n_retirer: ['Retirer cette adresse', 'Remove this address'], rr_n_confirmer: ['Retirer {n} ? Elle ne recevra plus rien dès que vous aurez enregistré.', 'Remove {n}? It stops receiving anything once you save.'],
  rr_n_sans_ventes: ['Personne n’est prévenu des ventes.', 'Nobody is notified of sales.'], rr_n_secours: ['Pas d’adresse choisie pour {q} : envoi à {a}.', 'No address chosen for {q}: sent to {a}.'],
  rr_e_bien: ['Tout va bien. Vérifié à {h}.', 'All good. Checked at {h}.'], rr_e_jamais: ['Premier contrôle dans les 15 minutes qui suivent la mise en ligne.', 'First check within 15 minutes of going live.'], rr_e_vieux: ['Le contrôle ne tourne plus depuis le {h}. Regardez Netlify, Functions.', 'Checks stopped on {h}. See Netlify, Functions.'],
  rr_e_page: ['Une page ne s’ouvre plus', 'A page does not open'], rr_e_paiement: ['Un paiement sans commande', 'A payment without an order'], rr_e_billet: ['Un billet pas parti par e-mail', 'A ticket email not sent'], rr_e_caisse: ['Des clients n’arrivent pas à payer', 'Customers cannot pay'], rr_e_annonce: ['Une annonce programmée n’est pas partie', 'A scheduled announcement was not sent'], rr_e_stripe: ['Stripe ne répond pas', 'Stripe does not respond'], rr_e_sejour: ['Une confirmation de séjour pas partie', 'A trip confirmation not sent'],
  rr_couleurs: ['Formulaire aux couleurs du thème', 'Form in the theme colours'], rr_couleurs_s: ['Éteint : le formulaire de carte reste clair, même en thème sombre', 'Off: the card form stays light, even in dark theme'],
  rr_affiches: ['Affiches des soirées', 'Party posters'], rr_affiches_s: ['En haut du billet, avant le formulaire', 'At the top of the ticket, before the form'],
  rr_liasse: ['Autres billets derrière', 'Other tickets behind'], rr_liasse_s: ['Des billets de couleur dépassent du billet principal', 'Coloured tickets stick out behind the main one'],
  rr_avant: ['Pas encore enregistré', 'Not saved yet'],
});

/* mêmes bornes que le serveur (lib/site/reglages.mjs) */
const BORNES = { pourcentage: [1, 50], commission_scout: [0, 100], commission_elite: [0, 100], seuil_elite: [1, 100000], seuil: [2, 20], offertes: [1, 5], validite_mois: [0, 24], seuil_avis: [1, 5] };
const DECIMAUX = new Set(['pourcentage', 'commission_scout', 'commission_elite']);
const AVIS = 'soiree_lendemain.';

/** Phrase : texte et mots modifiables à leur place ({cle} → nœud). */
/* « % », « , » et « . » restent collés à leur mot : jamais seuls au début d'une ligne */
const COLLE = /^(\s?%[.,]?|[.,])/;
const phrase = (texte, noeuds) => el('p', { class: 'ph' }, ...texte.split(/\{(\w+)\}/).map((x, i, l) => {
  if (i % 2 === 0) return i ? x.replace(COLLE, '') : x;
  const suite = l[i + 1].match(COLLE)?.[0];
  return suite ? el('span', { class: 'ph-colle' }, noeuds[x], suite) : noeuds[x];
}));

const jourCase = d => (/^\d{4}-\d{2}-\d{2}/.test(d || '') ? new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
/** Destinations et soirées (jamais les pass) à cocher, rangées par destination. */
async function listesCases(ctx) {
  const [cfg, site] = await Promise.all([ctx.fonction?.('admin-ticket-config').catch(() => null), ctx.api('?action=billets').catch(() => null)]);
  const destinations = site?.destinations || [];
  const soirees = rangerBillets((cfg?.tickets || []).filter(x => !x.pass), site?.rangement || {}, destinations)
    .flatMap(g => g.tickets.map(x => ({ id: x.id, nom: x.name, detail: jourCase(x.date), groupe: g.titre })));
  return { destinations: destinations.map(d => ({ id: d.id, nom: d.titre })), soirees };
}

/** Une phrase liée à un document : mots, erreurs, pastilles « avant → maintenant ». */
function phraseLiee(R, nom, prefixe, cle, mots, { extra = {}, options = {} } = {}) {
  const errId = 'ph-err-' + cle, erreur = el('p', { class: 'mka-err', id: errId, role: 'alert' });
  const poses = {};
  const val = k => R.magasin.valeur(nom, prefixe + k);
  const dire = k => { const e = poses[k].erreur(); erreur.textContent = e; };
  for (const k of mots) {
    const commun = { chemin: prefixe + k, nom: t('rr_' + k), valeur: val(k), erreurId: errId, surChange: v => { R.magasin.changer(nom, prefixe + k, v); dire(k); } };
    poses[k] = options[k] ? motChoix({ ...commun, options: options[k] }) : motNombre({ ...commun, min: BORNES[k][0], max: BORNES[k][1], entier: !DECIMAUX.has(k), videOk: k === 'validite_mois' });
  }
  const affiche = (k, v) => (options[k] ? options[k].find(o => o.v === v)?.nom || v : v == null ? '0' : String(v));
  const avant = changements(() => mots.filter(k => (val(k) ?? 0) !== (R.magasin.depart(nom, prefixe + k) ?? 0)).map(k => {
    const d = R.magasin.depart(nom, prefixe + k);
    return { cle: prefixe + k, nom: t('rr_' + k), avant: affiche(k, d), apres: affiche(k, val(k)), revenir: () => { poses[k].poser(d ?? null); R.magasin.changer(nom, prefixe + k, d ?? null); erreur.textContent = ''; } };
  }));
  return {
    noeuds: [phrase(t('rr_' + cle + '_phrase'), { ...Object.fromEntries(mots.map(k => [k, poses[k].element])), ...extra }), erreur, avant.element],
    maj() { for (const k of mots) if (document.activeElement !== poses[k].input) poses[k].poser(val(k) ?? null); avant.maj(); },
    /** Refus du serveur ou valeur hors bornes : vrai si l'un des mots est en cause. */
    refuser(chemin, message) { const k = mots.find(x => prefixe + x === chemin); if (!k) return false; poses[k].input.setAttribute('aria-invalid', 'true'); erreur.textContent = nomme(t('rr_' + k), message); poses[k].input.focus(); return true; },
    juger() { const k = mots.find(x => poses[x].erreur()); if (!k) return true; dire(k); poses[k].input.focus(); return false; },
  };
}

const NOTIFS = ['ventes', 'problemes', 'messages', 'candidatures'];
/** Adresses de l'équipe : une ligne chacune, son panneau choisit ce qu'elle reçoit. */
function personnes({ magasin, ...reste }) {
  const R = { magasin, ...reste }, schema = magasin.doc('emails').schema.find(x => x.cle === 'notifications').champs;
  const liste = () => magasin.valeur('emails', 'notifications') || [], poser = l => magasin.poser('emails', { ...magasin.doc('emails').contenu, notifications: l });
  const rangs = el('div'), secours = el('p', { class: 'vz-s rg-secours', 'data-rg-secours': true });
  function ouvrir(i) {
    const lire = () => liste()[i];
    panneauChamps(R, { nom: 'emails', titre: lire().email || t('rr_n_neuve'), sous: t('rr_n_sous'), cle: 'notif', schema, prefixe: `notifications[${i}]`, lire, ecrire: x => poser(liste().map((y, j) => (j === i ? x : y))),
      surFermeture: () => { if (liste().some(x => !x.email)) poser(liste().filter(x => x.email)); }, /* ligne laissée vide : oubliée */
      bas: () => el('button', { type: 'button', class: 'vz-bt vz-bt--mal', 'data-rg-notif-retirer': true, texte: t('rr_n_retirer'), onclick: () => {
        if (lire().email && !window.confirm(t('rr_n_confirmer', { n: lire().email }))) return;
        const l = liste().filter((_, j) => j !== i); fermerPanneau(); poser(l);
      } }) });
  }
  const ajout = el('button', { type: 'button', class: 'vz-bt rg-notif-ajout', 'data-rg-notif-ajout': true, texte: t('rr_n_ajout'), onclick: () => { poser([...liste(), { email: '', ventes: true, problemes: true, messages: false, candidatures: false }]); ouvrir(liste().length - 1); } });
  const recoit = x => { const l = NOTIFS.filter(k => x[k]).map(k => t('rr_n_' + k)).join(', '); return l ? l[0].toUpperCase() + l.slice(1) : t('rr_n_rien'); };
  function maj() {
    const l = liste(), sans = k => !l.some(x => x.email && x[k]), adresse = { problemes: 'messages', messages: 'messages', candidatures: 'candidature' }, par = new Map();
    remplir(rangs, ...l.map((x, i) => ligne({ nom: x.email || t('rr_n_neuve'), sous: recoit(x), faire: () => ouvrir(i), attrs: { 'data-rg-notif': i } })));
    for (const k of Object.keys(adresse).filter(sans)) { const a = magasin.valeur('emails', adresse[k] + '.destinataire'); par.set(a, [...(par.get(a) || []), t('rr_n_' + k)]); }
    secours.textContent = [sans('ventes') ? t('rr_n_sans_ventes') : '', ...[...par].map(([a, q]) => t('rr_n_secours', { q: q.join(', '), a }))].filter(Boolean).join(' ');
  }
  return { element: el('div', {}, rangs, secours, ajout), maj };
}

const ARRET_MS = 60 * 6e4; /* un contrôle passe toutes les 15 minutes */
const moment = (iso, jour) => new Date(iso).toLocaleString(document.documentElement.lang === 'en' ? 'en-US' : 'fr-FR', { hour: '2-digit', minute: '2-digit', ...(jour ? { day: 'numeric', month: 'long' } : {}) });
/** Dernier contrôle du site : tout va bien, ou les pannes en cours. */
function etatSite({ verifie, problemes = [] }) {
  if (!verifie && !problemes.length) return [el('p', { class: 'vz-s', texte: t('rr_e_jamais') })];
  const arrete = verifie && Date.now() - Date.parse(verifie) > ARRET_MS;
  return [
    ...problemes.map(p => el('p', { class: 'mka-err', 'data-rg-panne': p.type }, el('b', { texte: t('rr_e_' + p.type) }), ...(p.detail || []).map(d => el('span', { texte: d })))),
    arrete ? el('p', { class: 'mka-err', texte: t('rr_e_vieux', { h: moment(verifie, true) }) }) : problemes.length ? null : el('p', { class: 'vz-s', texte: t('rr_e_bien', { h: moment(verifie) }) }),
  ];
}

/** Contenu de l'onglet. Rend { noeuds, maj(nom, anime), juger(), refuser(nom, chemin, message) }. */
export async function ongletRegles(R) {
  const { magasin } = R;
  await Promise.all(['ambassadeurs', 'invitations', 'fenetre_paiement', 'emails'].map(n => magasin.lire(n)));
  const v = (n, c) => magasin.valeur(n, c);
  const schemaDe = (nom, cle, groupe) => { const s = magasin.doc(nom).schema; return (groupe ? s.find(x => x.cle === groupe).champs : s).find(x => x.cle === cle); };
  /* un seul champ dans un panneau ; `groupe` obligatoire pour qu'une valeur vidée n'efface pas ses voisines */
  const simple = (nom, titre, cle, groupe) => () => panneauChamps(R, { nom, titre, cle: 'regle-' + (groupe || cle),
    schema: groupe ? [{ ...magasin.doc(nom).schema.find(x => x.cle === groupe), requis: true, aide: null, champs: [schemaDe(nom, cle, groupe)] }] : [schemaDe(nom, cle)] });

  const amb = phraseLiee(R, 'ambassadeurs', '', 'amb', ['pourcentage', 'commission_scout', 'commission_elite', 'seuil_elite']);
  const coupon = ligne({ nom: t('rr_coupon'), faire: simple('ambassadeurs', t('rr_coupon'), 'coupon'), attrs: { 'data-rg-ouvrir': 'coupon' } });

  const soirees = el('span'), sansFin = el('span'), coupe = el('p', { class: 'vz-s rg-coupe', texte: t('rr_coupe') });
  const inv = phraseLiee(R, 'invitations', '', 'inv', ['seuil', 'offertes', 'validite_mois', 'portee'], { extra: { soirees, sans_fin: sansFin },
    options: { portee: schemaDe('invitations', 'portee').valeurs.map(x => ({ v: x, nom: t('rr_p_' + x) })) } });
  const inter = (cle, nom, sous) => bascule({ nom, sous, actif: v('invitations', cle), attrs: { 'data-chemin': cle }, surChange: oui => magasin.changer('invitations', cle, oui) });
  const actif = inter('actif', t('rr_actif'), t('rr_actif_s')), progres = inter('progres', t('rr_progres'), t('rr_progres_s')), devenir = inter('ambassadeur', t('rr_devenir'), t('rr_devenir_s'));
  const blocInv = el('div', { class: 'rg-lie' }, ...inv.noeuds);

  /* villes ou soirées choisies : cases du formulaire commun, chargées seulement si on en a besoin */
  const zoneCases = el('div', { class: 'rg-cases' });
  let listes = null, montree = null, formCases = null;
  async function majCases(force) {
    const p = v('invitations', 'portee'), cle = p === 'destinations' || p === 'billets' ? p : null;
    if (cle === montree && !force) return;
    montree = cle; formCases = null;
    if (!cle) return void remplir(zoneCases);
    if (!listes) { remplir(zoneCases, squelette(t('chargement'), 'court')); listes = await listesCases(R.ctx); }
    if (montree !== cle) return;
    const f = creerFormulaire([{ ...schemaDe('invitations', cle), si: undefined }], { [cle]: v('invitations', cle) || [] }, { references: listes, surChangement: () => magasin.changer('invitations', cle, f.valeurs()[cle]) });
    formCases = f;
    remplir(zoneCases, f.element);
    if (!matchMedia('(prefers-reduced-motion:reduce)').matches) zoneCases.animate?.([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  /* fenêtre de paiement : ses textes sont dans Textes › Panier */
  const pai = Object.fromEntries(['couleurs', 'affiches', 'liasse'].map(k => [k, bascule({ nom: t('rr_' + k), sous: t('rr_' + k + '_s'), actif: v('fenetre_paiement', k) !== false, attrs: { 'data-chemin': k }, surChange: oui => magasin.changer('fenetre_paiement', k, oui) })]));

  const avis = phraseLiee(R, 'emails', AVIS, 'avis', ['seuil_avis']);
  const mots = ligne({ nom: t('rr_mots'), faire: simple('emails', t('rr_mots'), 'mots_interdits', 'soiree_lendemain'), attrs: { 'data-rg-ouvrir': 'mots' } });
  const alerte = bascule({ nom: t('rr_alerte'), sous: t('rr_alerte_s'), actif: v('emails', 'surveillance.actif') !== false, attrs: { 'data-chemin': 'surveillance.actif' }, surChange: oui => magasin.changer('emails', 'surveillance.actif', oui) });
  const sante = el('div', { class: 'rg-sante', 'data-rg-sante': true, role: 'status' });
  R.ctx.api('?action=incidents').then(s => remplir(sante, ...etatSite(s))).catch(e => console.error('état du site non lu', e));
  const equipe = personnes(R), qui = { contact: ['contact', null] };
  const lignesQui = Object.fromEntries(Object.entries(qui).map(([k, [cle, groupe]]) => [k, ligne({ nom: t('rr_' + k), faire: simple('emails', t('rr_' + k), cle, groupe), attrs: { 'data-rg-ouvrir': k } })]));

  const sous = (l, texte) => { const s = l.querySelector('[data-le-sous]'); if (s.textContent !== texte) s.textContent = texte; };
  function maj(nom, anime) {
    amb.maj(); inv.maj(); avis.maj();
    for (const k of Object.keys(pai)) pai[k].poser(v('fenetre_paiement', k) !== false);
    const c = v('ambassadeurs', 'coupon'); sous(coupon, c ? t('rr_coupon_oui', { c }) : t('rr_coupon_non'));
    soirees.textContent = t(Number(v('invitations', 'offertes')) > 1 ? 'rr_offerte_n' : 'rr_offerte_1');
    sansFin.textContent = Number(v('invitations', 'validite_mois')) ? '' : t('rr_sans_fin');
    const oui = !!v('invitations', 'actif');
    actif.poser(oui); progres.poser(v('invitations', 'progres') !== false); devenir.poser(v('invitations', 'ambassadeur') !== false);
    blocInv.classList.toggle('rg-lie--eteint', !oui); coupe.hidden = oui;
    sous(mots, v('emails', AVIS + 'mots_interdits') || t('rr_mots_non'));
    alerte.poser(v('emails', 'surveillance.actif') !== false); equipe.maj();
    sous(lignesQui.contact, v('emails', 'contact') || '');
    majCases(anime && nom === 'invitations').catch(e => R.signaler(e));
  }
  maj(null, false);

  const s = (cle, titre, ...corps) => section('rg-' + cle, titre, { attrs: { 'data-rg': cle } }, ...corps);
  return {
    noeuds: [
      s('ambassadeurs', t('rr_amb'), ...amb.noeuds, coupon),
      s('invitations', t('rr_inv'), actif.element, blocInv, zoneCases, coupe, progres.element, devenir.element),
      s('paiement', t('rr_paiement'), ...Object.values(pai).map(x => x.element)),
      s('avis', t('rr_avis'), ...avis.noeuds, mots),
      sectionPush({ jeton: R.ctx.jeton, annoncer: R.annoncer, signaler: R.signaler }),
      s('qui', t('rr_qui'), equipe.element, alerte.element, sante, ...Object.values(lignesQui)),
    ],
    maj,
    juger: () => amb.juger() && inv.juger() && avis.juger(),
    refuser: (nom, chemin, message) => (nom === 'ambassadeurs' ? amb : nom === 'invitations' ? inv : avis).refuser(chemin, message)
      || (nom === 'invitations' && formCases ? !formCases.erreursServeur([{ champ: chemin, message: { fr: message, en: message } }]).length : false),
  };
}
