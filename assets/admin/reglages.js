// Écran « Réglages » (propriétaire) : règles en phrases, e-mails, séjours, textes du site, Meta, outils. Tous les onglets partagent
// le même magasin de documents « site:… » (reglages-doc.js) et la même barre « pas encore enregistré ».
import { t, lib, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { tete, onglets, echanger } from './mouvement.js';
import { fermerPanneau } from './ventes-panneau.js';
import { creerMagasin } from './reglages-doc.js';
import { ongletRegles } from './reglages-regles.js';
import { ongletEmails } from './reglages-emails.js';
import { ongletSejours } from './reglages-sejours.js';
import { ongletTextes } from './reglages-textes.js';
import { ongletMeta } from './reglages-meta.js';
import { ongletOutils } from './reglages-outils.js';

etendre({
  rg_titre: ['Réglages', 'Settings'],
  rg_o_regles: ['Règles', 'Rules'], rg_o_emails: ['E-mails', 'Emails'], rg_o_sejours: ['Séjours', 'Trips'], rg_o_textes: ['Textes', 'Texts'], rg_o_meta: ['Meta', 'Meta'], rg_o_outils: ['Outils', 'Tools'],
  rg_enregistrer: ['Enregistrer', 'Save'], rg_annuler: ['Annuler', 'Cancel'],
  rg_etat_ok: ['Tout est enregistré', 'Everything is saved'], rg_etat_sale: ['Pas encore enregistré', 'Not saved yet'],
  rg_ok: ['Réglages enregistrés. Le site les utilise d’ici une minute.', 'Settings saved. The site uses them within a minute.'],
});

export const ONGLETS = ['regles', 'emails', 'sejours', 'textes', 'meta', 'outils'];
const FAIRE = { regles: ongletRegles, emails: ongletEmails, sejours: ongletSejours, textes: ongletTextes, meta: ongletMeta, outils: ongletOutils };
/* anciennes adresses : #/reglages/ambassadeurs et /invitations ouvrent Règles au bon endroit */
const SECTIONS = ['ambassadeurs', 'invitations', 'paiement', 'avis', 'push', 'qui'];
const OU = { ambassadeurs: 'regles', invitations: 'regles', sejours: 'sejours', textes: 'textes', meta: 'meta' };
const demande = nom => (/^#\/reglages\/?$/.test(location.hash) ? ['regles'] : SECTIONS.includes(nom) ? ['regles', nom] : [ONGLETS.includes(nom) ? nom : 'regles']);

/** Barre du bas : monte dès qu'un réglage change, dit « Tout est enregistré », puis redescend. */
function creerBarre({ enregistrer, annuler }) {
  const etat = el('p', { class: 'rg-etat', 'data-rg-etat': true, role: 'status', texte: t('rg_etat_ok') });
  const oui = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-ad-action': 'reglage', texte: t('rg_enregistrer'), onclick: enregistrer });
  const non = el('button', { type: 'button', class: 'vz-bt', 'data-rg-annuler': true, texte: t('rg_annuler'), onclick: annuler });
  const barre = el('div', { class: 'mka-barre rg-barre', 'data-rg-barre': 'cachee' }, etat, non, oui);
  let fin;
  return Object.assign(barre, {
    dire(sale) {
      clearTimeout(fin);
      const avant = barre.dataset.rgBarre;
      etat.textContent = t(sale ? 'rg_etat_sale' : 'rg_etat_ok');
      if (sale) { barre.dataset.rgBarre = 'sale'; return; }
      if (avant === 'cachee') return;
      barre.dataset.rgBarre = 'fait'; fin = setTimeout(() => { barre.dataset.rgBarre = 'cachee'; }, 1400);
    },
    occuper(o) { oui.disabled = o; },
  });
}

export async function afficherReglages(main, ctx, nom) {
  const { api, annoncer, signaler, heure = x => x, actif = () => true } = ctx;
  let [courant, ancre] = demande(nom), vue = null, tour = 0;
  const recharger = () => afficherReglages(main, ctx, courant);
  const magasin = creerMagasin({ api, reprises: ctx.reprises, surEtat: sale => { ctx.surChangement(sale); barre.dire(sale); } });
  const R = { ctx, magasin, annoncer, signaler, enregistrer, redessiner: () => montrer(courant, 0), recharger, montrerDoc: doc => allerA(OU[doc] || 'emails') };

  /** Enregistre tout ce qui a changé. `panneau` : { nom, prefixe, erreurs } du panneau ouvert, pour y montrer un refus. Rend vrai si c'est fait. */
  async function enregistrer(panneau) {
    if (!panneau && vue?.juger && !vue.juger()) { annoncer(t('err_champs'), { ton: 'erreur' }); return false; }
    barre.occuper(true);
    try { await magasin.enregistrer(); annoncer(t('rg_ok'), { ton: 'ok' }); return true; } catch (e) {
      if (e.statut === 400 && e.corps?.erreurs) await refuser(e.reglage, e.corps.erreurs, panneau);
      else { if (e.statut === 401 || e.statut === 409) fermerPanneau(); signaler(e, recharger); }
      return false;
    } finally { barre.occuper(false); }
  }
  /** Refus du serveur : montré dans le panneau ouvert si c'est le sien, sinon là où se trouve le champ. */
  async function refuser(doc, erreurs, panneau) {
    const chemin = String(erreurs[0].champ || ''), message = lib(erreurs[0].message);
    annoncer(t('err_champs'), { ton: 'erreur' });
    if (panneau && panneau.nom === doc && (doc !== 'sejours' || chemin.startsWith(panneau.prefixe))) return panneau.erreurs(erreurs);
    fermerPanneau();
    if (vue.refuser?.(doc, chemin, message, erreurs)) return;
    const ou = OU[doc] || (/^(soiree_lendemain\.(seuil_avis|mots_interdits)|candidature|messages|contact)/.test(chemin) ? 'regles' : 'emails');
    if (ou !== courant) { await allerA(ou); if (vue.refuser?.(doc, chemin, message, erreurs)) return; }
    annoncer(message, { ton: 'erreur' });
  }

  const allerA = o => { if (o === courant) return null; barreOnglets.choisir(o); scrollTo(0, 0); return montrer(o, 0); };

  main.className = 'mka-main mka-main--reglages';
  const barre = creerBarre({ enregistrer: () => enregistrer(), annuler: () => { magasin.annuler(); annoncer(''); } });
  const zone = el('div', { id: 'rg-zone', role: 'tabpanel', class: 'rg-zone' });
  const barreOnglets = onglets({ liste: ONGLETS.map(o => ({ cle: o, nom: t('rg_o_' + o) })), actif: courant, titre: t('rg_titre'), panneau: 'rg-zone', attr: 'data-rg-onglet', surChoix: (o, sens) => { ancre = null; montrer(o, sens); scrollTo(0, 0); } });
  remplir(main, el('div', { class: 'vz rg' }, tete(t('rg_titre')), barreOnglets, zone), barre);
  magasin.ecouter((doc, anime) => vue?.maj(doc, anime));

  /** Montre un onglet : il glisse du côté où on l'a pris. */
  async function montrer(o, sens) {
    const n = ++tour; courant = o; vue = null;
    zone.setAttribute('aria-label', t('rg_o_' + o));
    if (location.hash.startsWith('#/reglages') && !ancre) history.replaceState(history.state, '', '#/reglages/' + o);
    remplir(zone, squelette(t('chargement')));
    let v;
    try { v = await FAIRE[o](R); } catch (e) { if (actif() && n === tour) signaler(e, recharger); return; }
    if (!actif() || n !== tour) return;
    vue = v; echanger(zone, sens, ...v.noeuds);
    if (ancre) zone.querySelector(`[data-rg="${ancre}"]`)?.scrollIntoView({ block: 'start' });
  }
  await montrer(courant, 0);
  if (actif() && magasin.aReprendre()) annoncer(t('reprise_dispo'), { ton: 'erreur', action: { texte: t('reprise_restaurer'), faire: () => magasin.reprendre().then(() => annoncer(t('reprise_ok'), { ton: 'ok' }), e => signaler(e, recharger)) } });
}
