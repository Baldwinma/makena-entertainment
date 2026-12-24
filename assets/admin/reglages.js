// Écran « Réglages » (propriétaire) : règles en phrases, e-mails, séjours, textes du site, Meta. Tous les onglets partagent
// le même magasin de documents « site:… » (reglages-doc.js) et la même barre « pas encore enregistré ».
import { t, lib, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { tete, onglets, echanger } from './mouvement.js';
import { ouvrirPanneau, fermerPanneau } from './ventes-panneau.js';
import { section } from './ventes-pieces.js';
import { ligne } from './lignes-ecran.js';
import { choixTaille } from './taille.js';
import { blocHistorique } from './historique.js';
import { creerMagasin } from './reglages-doc.js';
import { ongletRegles } from './reglages-regles.js';
import { ongletEmails } from './reglages-emails.js';
import { ongletSejours } from './reglages-sejours.js';
import { ongletTextes } from './reglages-textes.js';
import { ongletMeta } from './reglages-meta.js';

etendre({
  rg_titre: ['Réglages', 'Settings'],
  rg_o_regles: ['Règles', 'Rules'], rg_o_emails: ['E-mails', 'Emails'], rg_o_sejours: ['Séjours', 'Trips'], rg_o_textes: ['Textes', 'Texts'], rg_o_meta: ['Meta', 'Meta'],
  rg_enregistrer: ['Enregistrer', 'Save'], rg_annuler: ['Annuler', 'Cancel'],
  rg_etat_ok: ['Tout est enregistré', 'Everything is saved'], rg_etat_sale: ['Pas encore enregistré', 'Not saved yet'],
  rg_ok: ['Réglages enregistrés. Le site les utilise d’ici une minute.', 'Settings saved. The site uses them within a minute.'],
  rg_outils: ['Versions et cache', 'Versions and cache'],
  rg_versions_s: ['Revenir à des réglages d’avant', 'Go back to earlier settings'],
  rg_d_ambassadeurs: ['Ambassadeurs', 'Ambassadors'], rg_d_invitations: ['Invitations', 'Invites'], rg_d_emails: ['E-mails et avis', 'Emails and reviews'], rg_d_sejours: ['Séjours', 'Trips'], rg_d_textes: ['Textes du site', 'Site texts'],
});

export const ONGLETS = ['regles', 'emails', 'sejours', 'textes', 'meta'];
const FAIRE = { regles: ongletRegles, emails: ongletEmails, sejours: ongletSejours, textes: ongletTextes, meta: ongletMeta };
const DOCS = { regles: ['ambassadeurs', 'invitations', 'emails'], emails: ['emails'], sejours: ['sejours'], textes: ['textes'], meta: [] };
/* anciennes adresses : #/reglages/ambassadeurs et /invitations ouvrent Règles au bon endroit */
const SECTIONS = ['ambassadeurs', 'invitations', 'avis', 'qui'];
const OU = { ambassadeurs: 'regles', invitations: 'regles', sejours: 'sejours', textes: 'textes' };
const demande = nom => (/^#\/reglages\/?$/.test(location.hash) ? ['regles'] : SECTIONS.includes(nom) ? ['regles', nom] : [ONGLETS.includes(nom) ? nom : 'regles']);

/* Vider le cache du site (étiquette « site ») : après un changement fait directement dans Supabase. */
async function viderCache(bouton, { api, annoncer, signaler }) {
  bouton.disabled = true;
  bouton.setAttribute('aria-busy', 'true');
  try {
    const r = await api('', { action: 'vider-cache' });
    annoncer(t(r.purge ? 'vc_fait' : 'vc_rate'), { ton: r.purge ? 'ok' : 'erreur' });
  } catch (e) { signaler(e); } finally { if (bouton.isConnected) { bouton.disabled = false; bouton.removeAttribute('aria-busy'); } }
}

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
  const R = { ctx, magasin, annoncer, signaler, enregistrer, redessiner: () => montrer(courant, 0) };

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
    if (ou !== courant) { barreOnglets.choisir(ou); await montrer(ou, 0); if (vue.refuser?.(doc, chemin, message, erreurs)) return; }
    annoncer(message, { ton: 'erreur' });
  }

  /* Versions précédentes : une version remise dans les réglages reste à enregistrer ; ses valeurs arrivent en mouvement. */
  function versions() {
    const blocs = DOCS[courant].map(doc => {
      const h = blocHistorique(doc, { api, signaler, heure, suffixe: '_rg', url: '?action=historique&reglage=' + doc, restaurer: async (n, quand, le) => {
        if (magasin.sale(doc) && !window.confirm(t('hi_confirmer_rg', { d: quand }))) return;
        try {
          const r = await api(`?action=reglage&nom=${doc}&n=${n}&le=${encodeURIComponent(String(le))}`);
          fermerPanneau(); magasin.poser(doc, r.contenu, { anime: true }); annoncer(t('hi_ok_rg', { d: quand }), { ton: 'ok' });
        } catch (e) {
          if (e.statut === 409 && e.corps?.erreur === 'historique_change') { h.recharger(); annoncer(t('hi_change'), { ton: 'erreur' }); } else { fermerPanneau(); signaler(e, recharger); }
        }
      } });
      h.open = true; h.dataset.rgVersionsDe = doc;
      return el('div', { class: 'rg-versions' }, DOCS[courant].length > 1 ? el('h3', { texte: t('rg_d_' + doc) }) : null, h);
    });
    ouvrirPanneau({ titre: t('hi_titre'), sous: t('rg_versions_s'), cle: 'versions' }, ...blocs);
  }

  main.className = 'mka-main mka-main--reglages';
  const barre = creerBarre({ enregistrer: () => enregistrer(), annuler: () => { magasin.annuler(); annoncer(''); } });
  const zone = el('div', { id: 'rg-zone', role: 'tabpanel', class: 'rg-zone' });
  const barreOnglets = onglets({ liste: ONGLETS.map(o => ({ cle: o, nom: t('rg_o_' + o) })), actif: courant, titre: t('rg_titre'), panneau: 'rg-zone', attr: 'data-rg-onglet', surChoix: (o, sens) => { ancre = null; montrer(o, sens); scrollTo(0, 0); } });
  const vider = ligne({ nom: t('vc_bouton'), sous: t('vc_aide'), attrs: { 'data-rg-vider-cache': true }, faire: () => viderCache(vider, ctx) });
  const histo = ligne({ nom: t('hi_titre'), sous: t('rg_versions_s'), attrs: { 'data-rg-versions': true }, faire: versions });
  remplir(main, el('div', { class: 'vz rg' }, tete(t('rg_titre')), barreOnglets, zone, section('rg-taille', t('ta_titre'), {}, el('p', { class: 'vz-s', texte: t('ta_aide') }), choixTaille()), section('rg-outils', t('rg_outils'), {}, histo, vider)), barre);
  magasin.ecouter((doc, anime) => vue?.maj(doc, anime));

  /** Montre un onglet : il glisse du côté où on l'a pris. */
  async function montrer(o, sens) {
    const n = ++tour; courant = o; vue = null;
    zone.setAttribute('aria-label', t('rg_o_' + o)); histo.hidden = !DOCS[o].length;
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
