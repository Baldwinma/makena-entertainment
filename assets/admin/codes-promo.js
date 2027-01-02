// Écran « Codes promo » (propriétaire) : les coupons, leur interrupteur, et le panneau pour créer ou modifier.
// Document app_settings « site:codes_promo » (admin-site ?action=reglage&nom=codes_promo) ; le paiement vérifie tout côté serveur.
import { t, etendre } from './i18n.js';
import { el, remplir, squelette } from './dom.js';
import { svg } from './ventes-graphes.js';
import { interrupteur, reordonner, retirer, tete } from './mouvement.js';
import { fermerPanneau } from './ventes-panneau.js';
import { coupon, etatCode } from './codes-promo-coupon.js';
import { ouvrirCode } from './codes-promo-fiche.js';
export { etatCode };

etendre({
  cp_titre: ['Codes promo', 'Promo codes'], cp_intro: ['Le client tape le code dans son panier.', 'Customers type the code in their cart.'],
  cp_vide: ['Aucun code promo pour l’instant.', 'No promo code yet.'], cp_marche: ['{c} actif', '{c} active'],
  cp_ok: ['Code {c} enregistré.', 'Code {c} saved.'], cp_ok_suppr: ['Code {c} supprimé.', 'Code {c} deleted.'], cp_ok_on: ['{c} marche.', '{c} is on.'], cp_ok_off: ['{c} est coupé.', '{c} is off.'],
});

/* écran affiché en ce moment : une saisie reprise après « Recharger » part de sa version, pas de l'ancienne */
let ecran = null, attente = null;
function reprendre(...x) { if (ecran) { attente = null; ecran(...x); } else attente = x; }

export async function afficherCodesPromo(main, ctx) {
  const { api, annoncer, signaler, actif = () => true } = ctx;
  const recharger = () => { fermerPanneau(); return afficherCodesPromo(main, ctx); };
  ecran = null;
  main.className = 'mka-main mka-main--codes';
  main.setAttribute('aria-busy', 'true');
  remplir(main, el('div', { class: 'vz' }, tete(t('cp_titre')), squelette(t('chargement'))));
  let d, cfg, site;
  try {
    [d, cfg, site] = await Promise.all([api('?action=reglage&nom=codes_promo'), ctx.fonction('admin-ticket-config').catch(() => null), api('?action=billets').catch(() => null)]);
  } catch (e) { main.removeAttribute('aria-busy'); return signaler(e, recharger); }
  if (!actif()) return;
  main.removeAttribute('aria-busy');
  let version = d.version, codes = d.contenu.codes || [];
  const usages = d.usages || {}, tickets = cfg?.tickets || [], destinations = site?.destinations || [];
  const noms = { billet: new Map(tickets.map(x => [x.id, x.name])), destination: new Map(destinations.map(x => [x.id, x.titre])) };

  /* un enregistrement à la fois : chacun part de la version rendue par le précédent */
  let file = Promise.resolve();
  function enregistrer(faire, ok, err) {
    const tour = file.then(async () => {
      const liste = faire(codes);
      try {
        const r = await api('', { action: 'reglage', nom: 'codes_promo', contenu: { codes: liste }, version });
        version = r.version; codes = liste;
        annoncer(ok, { ton: 'ok' });
        return true;
      } catch (e) {
        if (e.statut === 400 && e.corps?.erreurs?.length && err) err.textContent = e.corps.erreurs.map(x => x.message?.[document.documentElement.lang === 'en' ? 'en' : 'fr'] || x.code).join(', ');
        else signaler(e, recharger);
        return false;
      }
    });
    file = tour;
    return tour;
  }

  const liste = el('ul', { class: 'cp-liste', role: 'list', 'data-cp-liste': true, 'aria-label': t('cp_titre') });
  const vide = el('div', { class: 'cp-vide', 'data-cp-vide': true }, el('p', { texte: t('cp_vide') }), el('button', { type: 'button', class: 'vz-bt vz-bt--plein', onclick: () => ouvrir(null), texte: t('cp_creer') }));
  const cartes = new Map(); /* code → { noeud, peindre, inter } */
  const trouver = nom => codes.find(x => x.code === nom);
  function carte(nom) {
    const inter = interrupteur({ actif: trouver(nom).actif !== false, nom: t('cp_marche', { c: nom }), attrs: { 'data-cp-bascule': nom }, surChange: async oui => {
      const fait = await enregistrer(l => l.map(x => (x.code === nom ? { ...x, actif: oui } : x)), t(oui ? 'cp_ok_on' : 'cp_ok_off', { c: nom }));
      if (fait) x.peindre(trouver(nom), usages[nom] || 0);
      return fait;
    } });
    const x = { ...coupon({ noms, destinations, ouvrir: () => ouvrir(nom), talon: inter, attrs: { 'data-cp-code': nom, 'data-mv': nom } }), inter };
    return x;
  }
  function dessiner() {
    for (const c of codes) if (!cartes.has(c.code)) cartes.set(c.code, carte(c.code));
    vide.hidden = codes.length > 0; liste.hidden = !codes.length;
    reordonner(liste, () => remplir(liste, ...codes.map(c => cartes.get(c.code).noeud)));
    for (const c of codes) { const x = cartes.get(c.code); x.peindre(c, usages[c.code] || 0); x.inter.setAttribute('aria-checked', String(c.actif !== false)); }
  }
  const panneau = { donnees: { tickets, rangement: site?.rangement || {}, destinations, noms }, usages, annoncer, actif, reprendre,
    autres: sauf => codes.map(x => x.code).filter(x => x !== sauf),
    async enregistrer(net, avant, err) {
      /* le nouveau coupon se pose en premier, un code modifié garde sa place */
      if (!await enregistrer(l => (avant === null ? [net, ...l] : l.map(x => (x.code === avant ? net : x))), t('cp_ok', { c: net.code }), err)) return false;
      if (avant !== null && avant !== net.code) cartes.delete(avant);
      fermerPanneau(); dessiner();
      return true;
    },
    async supprimer(nom) {
      if (!await enregistrer(l => l.filter(x => x.code !== nom), t('cp_ok_suppr', { c: nom }))) return false;
      fermerPanneau();
      const x = cartes.get(nom); cartes.delete(nom);
      if (x) await retirer(x.noeud, -1);
      dessiner();
      return true;
    } };
  function ouvrir(nom, brouillon) { ouvrirCode(panneau, (nom != null && trouver(nom)) || null, brouillon); }

  const creer = el('button', { type: 'button', class: 'vz-rond', 'data-cp-creer': true, 'aria-label': t('cp_creer'), onclick: () => ouvrir(null) }, svg('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'aria-hidden': 'true' }, svg('path', { d: 'M12 5v14M5 12h14' })));
  remplir(main, el('div', { class: 'vz cps' }, tete(t('cp_titre'), creer), el('p', { class: 'cp-intro', texte: t('cp_intro') }), vide, liste));
  dessiner();
  ecran = ouvrir; if (attente) reprendre(...attente);
}
