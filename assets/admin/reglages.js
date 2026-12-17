// Écran « Réglages » (propriétaire) : séjours, e-mails, ambassadeurs, textes du site. Chaque onglet est un document
// app_settings « site:… » édité avec le formulaire généré par son schéma (admin-site ?action=reglage).
import { rangerBillets } from './billets-arbre.js';
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { creerFormulaire } from './formulaire.js';
import { blocHistorique } from './historique.js';

etendre({
  reglages: ['Réglages', 'Settings'],
  rg_titre: ['Réglages', 'Settings'],
  rg_intro: ['Ce que le site, le paiement et les e-mails utilisent. Rien ne passe par le code.', 'What the site, checkout and emails use. Nothing goes through code.'],
  rg_onglets: ['Réglages', 'Settings'],
  rg_sejours: ['Séjours', 'Trips'],
  rg_sejours_aide: ['Prix, acompte, chambres et textes des e-mails de chaque séjour. Pour vendre un nouveau séjour : ajoutez-le ici, puis créez sa page voyage et sa page de réservation.', 'Prices, deposit, rooms and email texts for each trip. To sell a new trip: add it here, then create its trip page and its booking page.'],
  rg_emails: ['E-mails', 'Emails'],
  rg_emails_aide: ['Sujets et textes des e-mails envoyés aux clients. Les mots entre accolades sont remplacés à l’envoi.', 'Subjects and texts of the emails sent to customers. Words in braces are replaced when sending.'],
  rg_ambassadeurs: ['Ambassadeurs', 'Ambassadors'],
  rg_ambassadeurs_aide: ['Remise des codes promo créés à l’approbation et commissions.', 'Discount of the codes created on approval, and commissions.'],
  rg_invitations: ['Invitations', 'Invites'],
  rg_invitations_aide: ['Chaque acheteur reçoit un lien personnel sur sa page de confirmation. Quand ses amis achètent assez de soirées avec ce lien, il reçoit par e-mail un code pour une soirée offerte. Texte de l’e-mail : onglet E-mails.', 'Every buyer gets a personal link on their confirmation page. When friends buy enough nights with it, they get an email with a code for a free night. Email text: Emails tab.'],
  rg_invitations_court: ['Soirées offertes aux parrains', 'Free nights for referrers'],
  rg_textes: ['Textes du site', 'Site texts'],
  rg_textes_aide: ['Boutons, titres de section, libellés et messages des formulaires de toutes les pages. Laissez un champ vide pour garder le texte d’origine (en titre du champ).', 'Buttons, section titles, labels and form messages of every page. Leave a field empty to keep the original text (the field title).'],
  rg_enregistrer: ['Enregistrer les réglages', 'Save settings'],
  rg_sejours_court: ['Prix, acompte, chambres', 'Prices, deposit, rooms'],
  rg_emails_court: ['Sujets et textes envoyés aux clients', 'Subjects and texts sent to customers'],
  rg_ambassadeurs_court: ['Remise des codes et commissions', 'Code discount and commissions'],
  rg_textes_court: ['Boutons, titres et messages des pages', 'Buttons, titles and page messages'],
  rg_chercher: ['Chercher un réglage', 'Search a setting'],
  rg_chercher_ph: ['Ex. bouton, sujet, prix…', 'E.g. button, subject, price…'],
  rg_trouves: ['{n} réglages trouvés', '{n} settings found'],
  rg_trouve_1: ['1 réglage trouvé', '1 setting found'],
  rg_rien: ['Aucun réglage ne correspond. Essayez un autre mot.', 'No setting matches. Try another word.'],
  rg_etat_ok: ['Tout est enregistré', 'Everything is saved'],
  rg_etat_sale: ['Modifications non enregistrées', 'Unsaved changes'],
  rg_ok: ['Réglages enregistrés. Le site les utilise d’ici une minute.', 'Settings saved. The site uses them within a minute.'],
});

export const ONGLETS = ['sejours', 'emails', 'ambassadeurs', 'invitations', 'textes'];

/* icônes au trait (24×24), une par réglage */
const ICONES = {
  sejours: 'M3 17h18M5 17l-1-4 5 1 4-7 2 1-2 7 5 1 2 2M7 21h10',
  emails: 'M3 6h18v12H3zM3 6l9 7 9-7',
  ambassadeurs: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 3l1 2 2 .3-1.5 1.5.4 2.2-1.9-1-1.9 1 .4-2.2L14 5.3l2-.3z',
  invitations: 'M4 11h16v10H4zM2 7h20v4H2zM12 7v14M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1',
  textes: 'M4 6V4h16v2M12 4v16M9 20h6',
};
const SVG = 'http://www.w3.org/2000/svg';
function icone(nom) {
  const svg = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const d = document.createElementNS(SVG, 'path'); d.setAttribute('d', ICONES[nom]); svg.append(d);
  return svg;
}
const normal = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Recherche dans le formulaire : garde les champs dont le libellé, l'aide ou la valeur contient le mot ;
 *  ouvre les groupes repliés qui en contiennent, les referme quand la recherche est vidée. */
function chercheur(form, { rien, compte }) {
  const ouverts = new Set();
  return q => {
    const mot = normal(q.trim());
    form.querySelectorAll('.ad-rg-hors').forEach(x => x.classList.remove('ad-rg-hors'));
    for (const d of ouverts) d.open = false;
    ouverts.clear();
    if (!mot) { rien.hidden = true; compte.textContent = ''; return; }
    let n = 0;
    for (const c of form.querySelectorAll('.ad-champ')) {
      const champ = c.querySelector('[data-chemin]');
      const texte = normal(c.querySelector('label')?.textContent + ' ' + (c.querySelector('.ad-aide')?.textContent || '') + ' ' + (champ?.type === 'checkbox' ? '' : champ?.value || ''));
      if (texte.includes(mot)) { n++; for (let d = c.closest('details'); d; d = d.parentElement?.closest('details')) if (!d.open) { d.open = true; ouverts.add(d); } }
      else c.classList.add('ad-rg-hors');
    }
    /* groupes, éléments et blocs sans champ gardé : masqués */
    for (const b of [...form.querySelectorAll('.ad-groupe, .ad-element, .ad-section')].reverse()) if (!b.querySelector('.ad-champ:not(.ad-rg-hors)')) b.classList.add('ad-rg-hors');
    rien.hidden = n > 0;
    compte.textContent = n ? (n === 1 ? t('rg_trouve_1') : t('rg_trouves', { n })) : '';
  };
}

/** Listes des cases à cocher (Réglages › Invitations) : destinations et soirées (jamais les pass), rangées par destination. */
const jourCase = d => (/^\d{4}-\d{2}-\d{2}/.test(d || '') ? new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
async function listesCases(ctx) {
  const [cfg, site] = await Promise.all([ctx.fonction?.('admin-ticket-config').catch(() => null), ctx.api('?action=billets').catch(() => null)]);
  const destinations = site?.destinations || [];
  const soirees = rangerBillets((cfg?.tickets || []).filter(x => !x.pass), site?.rangement || {}, destinations)
    .flatMap(g => g.tickets.map(x => ({ id: x.id, nom: x.name, detail: jourCase(x.date), groupe: g.titre })));
  return { destinations: destinations.map(d => ({ id: d.id, nom: d.titre })), soirees };
}

export async function afficherReglages(main, ctx, nom = 'sejours', { n = null, quand = '', le = null, restaurer = null } = {}) {
  const { api, annoncer, signaler, heure = x => x, actif = () => true } = ctx;
  let sale = false;
  let changements = 0; /* saisie faite pendant un envoi : reste « non enregistrée » */
  const etat = el('p', { class: 'ad-rg-etat', 'data-rg-etat': true, role: 'status', texte: t('rg_etat_ok') });
  const surChangement = v => {
    sale = v !== false; if (sale) changements++; ctx.surChangement(v);
    etat.textContent = t(sale ? 'rg_etat_sale' : 'rg_etat_ok'); etat.classList.toggle('ad-rg-etat--sale', sale);
  };
  if (!ONGLETS.includes(nom)) nom = 'sejours';
  main.className = 'ad-main ad-main--reglages';
  const onglets = el('nav', { class: 'ad-rg-nav', 'aria-label': t('rg_onglets') },
    ...ONGLETS.map(o => el('a', { href: '#/reglages/' + o, class: 'ad-rg-lien', 'aria-current': o === nom ? 'page' : null, 'data-rg-onglet': o },
      el('span', { class: 'ad-rg-ico' }, icone(o)),
      el('span', { class: 'ad-rg-txt' }, el('span', { class: 'ad-rg-nom', texte: t('rg_' + o) }), el('span', { class: 'ad-rg-resume', texte: t('rg_' + o + '_court') })))));
  const entete = [el('h1', { texte: t('rg_titre') }), el('p', { class: 'ad-sous', texte: t('rg_intro') })];
  const cadre = (...contenu) => el('div', { class: 'ad-rg' }, onglets, el('div', { class: 'ad-rg-panneau' }, ...contenu));
  remplir(main, ...entete, cadre(el('p', { class: 'ad-sous', texte: t('chargement') })));
  let r;
  try { r = await api('?action=reglage&nom=' + nom + (n === null ? '' : '&n=' + n + '&le=' + encodeURIComponent(String(le)))); } catch (e) {
    if (!actif()) return;
    if (e.statut === 409 && e.corps?.erreur === 'historique_change') { await afficherReglages(main, ctx, nom); annoncer(t('hi_change'), { ton: 'erreur' }); return; }
    signaler(e, () => afficherReglages(main, ctx, nom, { n, quand, le })); return;
  }
  if (!actif()) return;
  let version = r.version;
  const cleReprise = 'reglage:' + nom;
  const reprise = restaurer ? null : ctx.reprises?.lire(cleReprise);
  const f = creerFormulaire(r.schema, restaurer || r.contenu, { surChangement, references: r.schema.some(c => c.type === 'cases') ? await listesCases(ctx) : {} });
  if (!actif()) return;
  ctx.reprises?.suivre(cleReprise, () => f.valeurs());
  const historique = blocHistorique(nom, { api, signaler, heure, suffixe: '_rg', url: '?action=historique&reglage=' + nom, restaurer: async (v, q, l) => {
    if (sale && !window.confirm(t('hi_confirmer_rg', { d: q }))) return;
    await afficherReglages(main, ctx, nom, { n: v, quand: q, le: l });
  } });
  const bouton = el('button', { type: 'button', class: 'ad-bt ad-bt--principal', 'data-ad-action': 'reglage', texte: t('rg_enregistrer'), onclick: async () => {
    if (!f.verifier()) { annoncer(t('err_champs'), { ton: 'erreur' }); return; }
    bouton.disabled = true;
    const n = changements;
    try {
      const res = await api('', { action: 'reglage', nom, contenu: f.valeurs(), version });
      version = res.version;
      if (changements === n) { surChangement(false); ctx.reprises?.oublier(cleReprise); } historique.recharger();
      annoncer(t('rg_ok'), { ton: 'ok' });
    } catch (e) {
      if (e.statut === 400 && e.corps?.erreurs) { f.erreursServeur(e.corps.erreurs); annoncer(t('err_champs'), { ton: 'erreur' }); }
      else signaler(e, () => afficherReglages(main, ctx, nom));
    } finally { bouton.disabled = false; }
  } });
  const rien = el('p', { class: 'ad-rg-rien', 'data-rg-rien': true, hidden: true, texte: t('rg_rien') });
  const compte = el('p', { class: 'ad-meta ad-rg-compte', 'data-rg-compte': true, 'aria-live': 'polite' });
  const filtrer = chercheur(f.element, { rien, compte });
  const recherche = el('div', { class: 'ad-rg-cherche' },
    el('label', { for: 'rg-chercher', texte: t('rg_chercher') }),
    el('input', { id: 'rg-chercher', type: 'search', 'data-rg-chercher': true, placeholder: t('rg_chercher_ph'), autocomplete: 'off', oninput: e => filtrer(e.target.value) }),
    compte);
  remplir(main, ...entete,
    cadre(
      el('section', { class: 'ad-section ad-rg-section', 'data-rg': nom },
        el('div', { class: 'ad-rg-tete' }, el('span', { class: 'ad-rg-ico ad-rg-ico--grand' }, icone(nom)), el('div', {}, el('h2', { texte: t('rg_' + nom) }), el('p', { class: 'ad-aide', texte: t('rg_' + nom + '_aide') }))),
        recherche, rien, f.element),
      el('div', { class: 'ad-plus' }, historique)),
    el('div', { class: 'ad-barre ad-rg-barre' }, etat, bouton));
  /* mobile : la puce du réglage ouvert reste visible dans la bande */
  const actuel = onglets.querySelector('[aria-current=page]');
  if (actuel && onglets.scrollWidth > onglets.clientWidth) onglets.scrollLeft = actuel.offsetLeft - 16;
  if (n !== null) { surChangement(true); annoncer(t('hi_ok_rg', { d: quand }), { ton: 'ok' }); }
  if (restaurer) surChangement(true);
  if (reprise) annoncer(t('reprise_dispo'), { ton: 'erreur', action: { texte: t('reprise_restaurer'), faire: () => {
    ctx.reprises.oublier(cleReprise);
    afficherReglages(main, ctx, nom, { restaurer: reprise }).then(() => annoncer(t('reprise_ok'), { ton: 'ok' }));
  } } });
}
