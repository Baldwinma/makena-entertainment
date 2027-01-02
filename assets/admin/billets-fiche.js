// Billetterie : panneau d'un billet. Grand escalier des phases, réglage de la phase choisie, puis vente, lieu,
// paiement en plusieurs fois et liens vers la page. Le panneau reste ouvert après un enregistrement.
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { echanger, interrupteur } from './mouvement.js';
import { nombre, jour } from './ventes-pieces.js';
import { ouvrirPanneau, fermerPanneau, occuperPanneau } from './ventes-panneau.js';
import { champ, confirmer, icone, ligne, pied } from './billets-pieces.js';
import { grandEscalier } from './billets-marches.js';
import { ajouterPhase, blocPhase, brouillonDe, changements, direChangement, rangEnCours } from './billets-phase.js';
import { avecPropres, dateCommune, reglageDe } from './billets-fin-calc.js';
import { confirmerPassee, messageFin } from './billets-fin.js';
import { blocFois } from './billets-fois.js';
import { montrer } from './ouverture.js';

etendre({
  bl_enregistrer: ['Enregistrer', 'Save'], bl_ok_phases: ['{x} : phases enregistrées.', '{x}: phases saved.'], bl_autres_chg: ['et {n} autres changements', 'and {n} more changes'],
  bl_retirer_t: ['Retirer « {x} » ?', 'Remove “{x}”?'], bl_retirer_p: ['La phase disparaît du site à l’enregistrement.', 'The phase leaves the site when you save.'], bl_retirer_v: ['Les {n} billets déjà vendus restent valables. La phase disparaît du site à l’enregistrement.', 'The {n} tickets already sold stay valid. The phase leaves the site when you save.'],
  bl_remettre: ['Remettre {x}', 'Restore {x}'], bl_dabord: ['Enregistrez ou annulez d’abord vos changements.', 'Save or cancel your changes first.'],
  bl_quitter_t: ['Abandonner les changements de {x} ?', 'Discard the changes to {x}?'], bl_quitter_p: ['Les prix et les places n’ont pas été enregistrés.', 'Prices and spots have not been saved.'], bl_abandonner: ['Abandonner', 'Discard'],
  bl_passee: ['Soirée passée : ses prix ne servent plus sur le site.', 'Past event: its prices are no longer used on the site.'],
  bl_en_vente: ['En vente', 'On sale'], bl_v_oui: ['Les clients peuvent acheter', 'Customers can buy'], bl_v_non: ['Achat fermé sur le site', 'Buying is closed on the site'],
  bl_fermer_t: ['Fermer la vente de {x} ?', 'Close sales of {x}?'], bl_fermer_p: ['Plus personne ne pourra l’acheter. Les billets déjà vendus restent valables.', 'Nobody will be able to buy it. Tickets already sold stay valid.'], bl_fermer: ['Fermer la vente', 'Close sales'],
  bl_lieu: ['Lieu', 'Venue'], bl_lieu_origine: ['Lieu d’origine du billet', 'The ticket’s original venue'], bl_retour: ['Retour', 'Back'],
  bl_fois: ['Paiement en plusieurs fois', 'Pay in installments'], bl_fois_non: ['Pas proposé', 'Not offered'], bl_fois_oui: ['{n} fois', '{n} payments'],
  bl_page: ['Nom, photo, date et ouverture', 'Name, photo, date and opening'], bl_page_s: ['Dans Pages', 'In Pages'], bl_voir: ['Voir la page en ligne', 'View the live page'],
  bl_site: ['Phases, description et soirées incluses', 'Phases, description and included events'], bl_site_s: ['Dans « Billets créés ici »', 'In “Tickets created here”'],
});

/** id : billet à ouvrir ; ctx : données et actions de l'écran (billets.js). Rend { actualiser } pour suivre une relecture. */
export function ouvrirFiche(ctx, id) {
  let b, tk, d, choisie, bloc, sale = false, fini = false, envoi = false;
  const zone = el('div', { class: 'bl-fiche', 'data-bp-panneau': id });
  const couleur = ctx.couleur(id), dest = ctx.destDe(id);
  const accueil = el('div', { class: 'bl-fiche-v' }), blocZone = el('div'), reste = el('div', { class: 'bl-lignes' }), remettre = el('div', { class: 'vz-actifs bl-remettre' });
  const recap = el('div', { class: 'bl-recap', role: 'status' }), err = el('p', { class: 'mka-err', role: 'alert' });
  const btOk = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-enregistrer': true, texte: t('bl_enregistrer'), onclick: enregistrer });
  const bas = pied(recap, err, el('div', { class: 'bl-cote' }, el('button', { type: 'button', class: 'vz-bt', 'data-bl-annuler': true, texte: t('bl_annuler'), onclick: () => { repartir(); peindre(); } }), btOk));
  let escalier = null;

  /* chaque phase porte son réglage de date limite : même brouillon, même bouton Enregistrer que le prix */
  function lire() {
    b = ctx.lu(id); tk = ctx.tk(id);
    if (b && ctx.fins) b = { ...b, phases: b.phases.map(p => ({ ...p, fin: reglageDe(ctx.fins.contenu, id, p.id) })) };
  }
  const fins = ctx.fins ? { dest: dest?.id ? dest.titre : '', commune: p => dateCommune(ctx.fins.contenu, dest?.id, id, p) } : null;
  function repartir() { d = brouillonDe(b); if (!d.phases.some(p => p.id === choisie)) choisie = d.phases[Math.max(0, rangEnCours(d))]?.id; }
  function salir() {
    const l = changements(b, d); sale = l.length > 0 || d.phases.some(p => Object.keys(p.fautes || {}).length);
    montrer(bas, sale); err.textContent = '';
    remplir(recap, ...l.slice(-2).map(c => direChangement(b, c)), l.length > 2 ? el('p', { class: 'vz-s', texte: t('bl_autres_chg', { n: l.length - 2 }) }) : null);
    ctx.salir(sale);
  }
  function bouger() { escalier.maj(d.phases, choisie, b.etat === 'ferme' || b.etat === 'passe' ? -1 : rangEnCours(d)); salir(); }
  function montrerPhase(sens = 0) {
    const p = d.phases.find(x => x.id === choisie);
    bloc = p ? blocPhase({ b, tk, d, id: choisie, bouge: bouger, retirer, fins }) : null;
    echanger(blocZone, sens, bloc);
  }
  function choisir(x) {
    if (x === choisie) return;
    const r = y => d.phases.findIndex(p => p.id === y), sens = Math.sign(r(x) - r(choisie));
    choisie = x; bouger(); montrerPhase(sens);
  }
  function ajouter() { const p = ajouterPhase(d); choisir(p.id); bloc.nom?.focus({ preventScroll: true }); bloc.nom?.select(); }
  async function retirer(p) {
    if (!p.neuve && !await confirmer({ titre: t('bl_retirer_t', { x: p.nom }), texte: p.vendus ? t('bl_retirer_v', { n: nombre(p.vendus) }) : t('bl_retirer_p'), action: t('bl_retirer') })) return;
    const i = d.phases.indexOf(p); d.phases.splice(i, 1);
    choisie = d.phases[Math.max(0, i - 1)].id; bouger(); montrerPhase(-1);
    escalier.querySelector(`[data-bi-marche="${CSS.escape(choisie)}"]`)?.focus({ preventScroll: true });
  }

  /* envois : d'abord les dates (refusées si modifiées ailleurs : rien d'autre ne part), puis les prix et places (rejouables sans risque), la liste des phases en dernier */
  async function enregistrer() {
    const faute = d.phases.find(p => Object.keys(p.fautes || {}).length);
    if (faute) { if (faute.id !== choisie) choisir(faute.id); bloc.focusFaute(); return; }
    const l = changements(b, d), nets = new Map(l.filter(c => c.type === 'prix' || c.type === 'places').map(c => [c.phase.id, c.phase]));
    if (envoi) return;
    const dates = l.filter(c => c.type === 'fin' && !c.phase.neuve), passee = dates.find(c => c.apres.mode === 'date' && c.apres.date < ctx.aujDe(id) && !c.phase.epuisee);
    if (passee && !await confirmerPassee(passee.phase.nom)) return;
    /* pendant l'envoi, rien ne se tape (la relecture l'effacerait) ; fermer attend la fin */
    let finEnvoi; envoi = new Promise(r => { finEnvoi = r; }); zone.inert = true; occuperPanneau(true); btOk.disabled = true; btOk.setAttribute('aria-busy', 'true'); err.textContent = '';
    const releases = listeReleases();
    try {
      if (dates.length) await ctx.fins.enregistrer(avecPropres(ctx.fins.contenu, id, dates.map(c => ({ palier: c.phase.id, ...c.apres }))));
      for (const p of nets.values()) await ctx.config({ ticketId: id, tierId: p.id, priceCents: p.prix, capacity: p.cap });
      if (l.some(c => c.type === 'nom' || c.type === 'neuve' || c.type === 'retiree')) await ctx.config({ action: 'releases', ticketId: id, releases });
      await relire(); ctx.annoncer(t('bl_ok_phases', { x: b.nom }), { ton: 'ok' });
    } catch (e) { echec(e, m => { err.textContent = m; }); } finally { envoi = null; zone.inert = false; occuperPanneau(false); btOk.disabled = false; btOk.removeAttribute('aria-busy'); finEnvoi(); }
  }
  /* release d'origine : { id, nom } ; ajoutée (plus_N) : { id, nom, prix, capacite } ; nouvelle : sans id (prix en centimes) */
  function listeReleases(phases = d.phases) {
    const source = new Map(tk.tiers.map(x => [x.id, x]));
    return phases.map(p => (p.neuve ? { nom: p.nom, prix: p.prix, capacite: p.cap } : /^plus_/.test(p.id) ? { id: p.id, nom: p.nom, prix: source.get(p.id).defaultPrice, capacite: source.get(p.id).defaultCapacity ?? null } : { id: p.id, nom: p.nom }));
  }
  function echec(e, dire = m => ctx.annoncer(m, { ton: 'erreur' })) {
    if (!('statut' in Object(e))) console.error('billetterie', e);
    dire(messageFin(e));
  }
  /* brouillon rendu, données relues, puis le panneau repart des vraies valeurs (les marches glissent vers elles) */
  async function relire() { sale = false; ctx.salir(false); await ctx.recharger(); }

  async function rendrePhase(r, bt) {
    if (sale) return ctx.annoncer(t('bl_dabord'), { ton: 'erreur' });
    bt.disabled = true;
    try { await ctx.config({ action: 'releases', ticketId: id, releases: [...listeReleases(b.phases), { id: r.id, nom: r.name }] }); choisie = r.id; await relire(); ctx.annoncer(t('bl_ok_phases', { x: b.nom }), { ton: 'ok' }); } catch (e) { echec(e); } finally { bt.disabled = false; }
  }

  /* sous-écrans : arrivent de la droite, repartent à gauche ; l'accueil garde ses champs */
  let origine = null;
  function aller(cle, titre, ...contenu) {
    origine = cle;
    echanger(zone, 1, el('div', { class: 'bl-fiche-v', 'data-bi-sous': cle }, el('div', { class: 'bl-sous-t' }, el('button', { type: 'button', class: 'vz-rond', 'data-bi-retour': true, 'aria-label': t('bl_retour'), onclick: revenir }, icone('retour')), el('h3', { tabindex: '-1', texte: titre })), ...contenu));
    zone.closest('dialog').scrollTop = 0; zone.querySelector('.bl-sous-t h3').focus({ preventScroll: true });
  }
  function revenir() { if (!origine) return; const cle = origine; origine = null; echanger(zone, -1, accueil); zone.querySelector(`[data-bi-aller="${cle}"]`)?.focus({ preventScroll: true }); }

  function ouvrirLieu() {
    const c = ctx.lieux.get(id), input = el('input', { id: 'bi-lieu', class: 'bl-f', value: c.hasOverride ? c.effectiveLocation : '', placeholder: c.defaultLocation || '', autocomplete: 'off' });
    const bt = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', texte: t('bi_lieu_enr'), onclick: async () => {
      const v = input.value.trim(); bt.disabled = true;
      try { await ctx.enregistrerLieu({ ticketId: id, location: v }); ctx.lieux.set(id, { ...c, hasOverride: !!v, effectiveLocation: v || c.defaultLocation }); peindreLignes(); revenir(); ctx.annoncer(v ? t('bi_lieu_ok', { l: v }) : t('bi_lieu_defaut'), { ton: 'ok' }); } catch (e) { echec(e); } finally { bt.disabled = false; }
    } });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') bt.click(); });
    aller('lieu', t('bl_lieu'), el('div', { class: 'bl-fiche-v', 'data-bi-lieu': id }, champ(t('bi_lieu'), input, el('p', { class: 'vz-s', texte: t('bi_lieu_aide') })), bt));
  }
  function ouvrirFois() {
    aller('fois', t('bl_fois'), blocFois({ ticket: tk, regles: ctx.fois.regles, tickets: ctx.tickets(), prix: b.phases[Math.max(0, b.ici)]?.prix ?? null,
      enregistrer: ctx.fois.enregistrer, annoncer: ctx.annoncer, expire: () => echec({ statut: 401 }), fini: async () => { ctx.redessiner(); peindreLignes(); revenir(); } }));
  }

  function ligneVente() {
    const site = ctx.site.actif(id), oui = site ?? b.etat !== 'ferme';
    if (b.etat === 'passe' || site == null) return null;
    const sous = el('small', { texte: t(oui ? 'bl_v_oui' : 'bl_v_non') });
    return ligne({ titre: t('bl_en_vente'), sous, fin: interrupteur({ actif: oui, nom: `${t('bl_en_vente')}, ${b.nom}`, attrs: { 'data-bi-vente': true }, surChange: async v => {
      if (sale) { ctx.annoncer(t('bl_dabord'), { ton: 'erreur' }); return false; }
      if (!v && !await confirmer({ titre: t('bl_fermer_t', { x: b.nom }), texte: t('bl_fermer_p'), action: t('bl_fermer') })) return false;
      try { if (await ctx.site.basculer(id, v) === false) return false; await relire(); } catch (e) { echec(e); return false; }
    } }) });
  }
  function peindreLignes() {
    const c = ctx.lieux.get(id), r = ctx.fois?.regles.find(x => x.billet === id && x.actif);
    remplir(reste, ligneVente(),
      c ? ligne({ titre: t('bl_lieu'), sous: c.effectiveLocation || t('bl_lieu_origine'), faire: ouvrirLieu, attrs: { 'data-bi-aller': 'lieu' } }) : null,
      ctx.fois ? ligne({ titre: t('bl_fois'), sous: r ? t('bl_fois_oui', { n: r.fois }) : t('bl_fois_non'), faire: ouvrirFois, attrs: { 'data-bi-aller': 'fois' } }) : null,
      ctx.site.actif(id) != null ? ligne({ titre: t('bl_site'), sous: t('bl_site_s'), faire: () => { fermerPanneau(); if (!sale) ctx.site.ouvrir(id); }, attrs: { 'data-bi-site': true } }) : null,
      /* le nom affiché d'une soirée ou d'un pass vit dans la page de sa destination (programme, packages) */
      dest?.id ? ligne({ titre: t('bl_page'), sous: t('bl_page_s'), lien: '#/page/' + encodeURIComponent(dest.id), attrs: { 'data-bp-renommer': true } }) : null,
      dest?.chemin ? ligne({ titre: t('bl_voir'), lien: dest.chemin, dehors: true, attrs: { 'data-bp-voir': true } }) : null);
  }
  function peindre() {
    if (!escalier) {
      escalier = grandEscalier(b, couleur, { choisir, ajouter: tk.catalogue ? ajouter : null });
      remplir(accueil, escalier, b.etat === 'passe' ? el('p', { class: 'vz-s', texte: t('bl_passee') }) : null, blocZone, remettre, reste, bas);
    }
    bouger(); montrerPhase(); peindreLignes();
    montrer(remettre, !!tk.retirees?.length);
    remplir(remettre, ...(tk.retirees || []).map(r => el('button', { type: 'button', 'data-rel-retablir': r.id, texte: t('bl_remettre', { x: r.name }), onclick: e => rendrePhase(r, e.currentTarget) })));
  }

  const sous = () => [dest?.id ? dest.titre : null, b.debut ? jour(b.debut, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : tk.date].filter(Boolean).join(', ');
  const ouvrir = () => ouvrirPanneau({ titre: b.nom, sous: sous(), cle: 'billet:' + id, surFermeture: quitter }, zone);
  async function quitter() {
    if (envoi) { if (ctx.actif()) { ouvrir(); return occuperPanneau(true); } await envoi; } /* Échap répété force la fermeture : le panneau revient, il attend la réponse */
    if (!sale || fini || !ctx.actif()) { fini = true; ctx.salir(false); ctx.ferme(id); return; }
    if (await confirmer({ titre: t('bl_quitter_t', { x: b.nom }), texte: t('bl_quitter_p'), action: t('bl_abandonner') })) { sale = false; fini = true; ctx.salir(false); ctx.ferme(id); } else ouvrir();
  }

  lire(); repartir(); remplir(zone, accueil); ouvrir(); peindre();
  return { id, actualiser() {
    lire(); if (!b) { sale = false; occuperPanneau(false); return fermerPanneau(); }
    if (sale) return; /* une saisie en cours n'est jamais écrasée */
    repartir(); peindre();
  } };
}
