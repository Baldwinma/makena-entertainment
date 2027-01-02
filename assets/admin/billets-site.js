// Billetterie : « Billets créés ici » (site:billets), le formulaire complet généré par le schéma, avec sa version (conflit
// signalé), sa saisie gardée si la session expire, et les raccourcis de l'écran (ouvrir la vente, ajouter un billet).
import { t, etendre } from './i18n.js';
import { el, remplir } from './dom.js';
import { creerFormulaire } from './formulaire.js';
import { aGarder, reposer } from './fusion.js';

etendre({
  bl_ici: ['Billets créés ici', 'Tickets created here'], bl_ici_n: ['Billets créés ici ({n})', 'Tickets created here ({n})'],
  bl_ici_dabord: ['Enregistrez d’abord les billets créés ici, en bas de l’écran.', 'Save the tickets created here first, at the bottom of the screen.'],
});

/** site : réponse de ?action=billets ; ctx : { api, annoncer, signaler, reprises, salir(oui), recharger, relireTout }. */
export function billetsSite(site, ctx, restaurer) {
  let { version, contenu } = site, f, changes = 0, sale = false, envoi = false;
  const salir = v => { sale = v; ctx.salir(v); };
  const titre = el('span'), corps = el('div', { class: 'vz-pli-corps' });
  const bouton = el('button', { type: 'button', class: 'vz-bt vz-bt--plein', 'data-ad-action': 'billets', texte: t('bi_enregistrer_tout'), onclick: enregistrer });
  const noeud = el('details', { class: 'vz-pli bl-site', 'data-bl-site': true, open: !!restaurer }, el('summary', {}, titre), corps);
  function poser(depart) {
    f = creerFormulaire(site.schema, depart, { surChangement: v => { if (v !== false) changes++; salir(v !== false); } });
    const n = contenu.billets?.length || 0;
    titre.textContent = n ? t('bl_ici_n', { n }) : t('bl_ici');
    remplir(corps, f.element, el('div', { class: 'bl-site-pied' }, bouton));
  }
  poser(restaurer ? reposer(restaurer, contenu) : contenu);
  ctx.reprises?.suivre('billets', () => aGarder(contenu, f.valeurs()));
  if (restaurer) salir(true);

  async function relire() { const r = await ctx.api('?action=billets'); version = r.version; contenu = r.contenu; ctx.rangement(r); }
  async function enregistrer() {
    if (envoi) return;
    if (!f.verifier()) return ctx.annoncer(t('err_champs'), { ton: 'erreur' });
    envoi = true; bouton.disabled = true;
    const n = changes;
    try {
      version = (await ctx.api('', { action: 'billets', contenu: f.valeurs(), version })).version;
      if (changes !== n) return ctx.annoncer(t('bi_ok_site'), { ton: 'ok' }); /* saisie faite pendant l'envoi : gardée, reste « non enregistrée » */
      salir(false); ctx.reprises?.oublier('billets');
      await relire(); poser(contenu); await ctx.recharger();
      ctx.annoncer(t('bi_ok_site'), { ton: 'ok' });
    } catch (e) { if (e.statut === 400 && e.corps?.erreurs) f.erreursServeur(e.corps.erreurs); ctx.signaler(e, ctx.relireTout); } finally { envoi = false; bouton.disabled = false; }
  }
  /* changement direct depuis une fiche : refusé tant que le formulaire a une saisie en cours (elle serait perdue) */
  async function ecrire(billets) {
    if (sale) { ctx.annoncer(t('bl_ici_dabord'), { ton: 'erreur' }); return false; }
    try { version = (await ctx.api('', { action: 'billets', contenu: { ...contenu, billets }, version })).version; } catch (e) { if (e.statut === 409) { ctx.signaler(e, ctx.relireTout); return false; } throw e; }
    await relire(); poser(contenu);
    return true;
  }
  const liste = () => contenu.billets || [];
  return {
    noeud,
    actif: id => { const b = liste().find(x => x.id === id); return b ? !!b.actif : null; },
    ids: () => new Set(liste().map(b => b.id)),
    ajouter: b => ecrire([...liste(), b]),
    basculer: (id, oui) => ecrire(liste().map(b => (b.id === id ? { ...b, actif: oui } : b))),
    ouvrir(id) {
      noeud.open = true;
      const e = corps.querySelectorAll('[data-liste="billets"] > [data-element]')[liste().findIndex(b => b.id === id)];
      if (e?.matches('details')) e.open = true;
      (e || noeud).scrollIntoView({ block: 'start' }); e?.querySelector('summary, input')?.focus({ preventScroll: true });
    },
  };
}
