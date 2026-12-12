// Écran « Réglages » (propriétaire) : séjours, e-mails, ambassadeurs, textes du site. Chaque onglet est un document
// app_settings « site:… » édité avec le formulaire généré par son schéma (admin-site ?action=reglage).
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
  rg_textes: ['Textes du site', 'Site texts'],
  rg_textes_aide: ['Boutons, titres de section, libellés et messages des formulaires de toutes les pages. Laissez un champ vide pour garder le texte d’origine (en titre du champ).', 'Buttons, section titles, labels and form messages of every page. Leave a field empty to keep the original text (the field title).'],
  rg_enregistrer: ['Enregistrer les réglages', 'Save settings'],
  rg_ok: ['Réglages enregistrés. Le site les utilise d’ici une minute.', 'Settings saved. The site uses them within a minute.'],
});

export const ONGLETS = ['sejours', 'emails', 'ambassadeurs', 'textes'];

export async function afficherReglages(main, ctx, nom = 'sejours', { n = null, quand = '', le = null, restaurer = null } = {}) {
  const { api, annoncer, signaler, heure = x => x, actif = () => true } = ctx;
  let sale = false;
  let changements = 0; /* saisie faite pendant un envoi : reste « non enregistrée » */
  const surChangement = v => { sale = v !== false; if (sale) changements++; ctx.surChangement(v); };
  if (!ONGLETS.includes(nom)) nom = 'sejours';
  main.className = 'ad-main ad-main--reglages';
  const onglets = el('nav', { class: 'ad-onglets', 'aria-label': t('rg_onglets') },
    ...ONGLETS.map(o => el('a', { href: '#/reglages/' + o, 'aria-current': o === nom ? 'page' : null, 'data-rg-onglet': o, texte: t('rg_' + o) })));
  const entete = [el('h1', { texte: t('rg_titre') }), el('p', { class: 'ad-sous', texte: t('rg_intro') }), onglets];
  remplir(main, ...entete, el('p', { class: 'ad-sous', texte: t('chargement') }));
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
  const f = creerFormulaire(r.schema, restaurer || r.contenu, { surChangement });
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
  remplir(main, ...entete,
    el('section', { class: 'ad-section', 'data-rg': nom }, el('h2', { texte: t('rg_' + nom) }), el('p', { class: 'ad-aide', texte: t('rg_' + nom + '_aide') }), f.element),
    el('div', { class: 'ad-barre' }, bouton),
    el('div', { class: 'ad-plus' }, historique));
  if (n !== null) { surChangement(true); annoncer(t('hi_ok_rg', { d: quand }), { ton: 'ok' }); }
  if (restaurer) surChangement(true);
  if (reprise) annoncer(t('reprise_dispo'), { ton: 'erreur', action: { texte: t('reprise_restaurer'), faire: () => {
    ctx.reprises.oublier(cleReprise);
    afficherReglages(main, ctx, nom, { restaurer: reprise }).then(() => annoncer(t('reprise_ok'), { ton: 'ok' }));
  } } });
}
